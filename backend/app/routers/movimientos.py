from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, or_
from typing import Optional, List
from datetime import date
from ..core.database import get_db
from ..models.movimiento import Movimiento, MovimientoDetalle
from ..models.item import Item
from ..schemas.movimiento import (
    MovimientoCreate,
    MovimientoUpdate,
    MovimientoResponse,
)
from ..utils.audit_helper import registrar_auditoria

router = APIRouter(prefix="/movimientos", tags=["Movimientos"])


# ============================================
# HELPERS
# ============================================
def _serialize_movimiento(mov: Movimiento) -> dict:
    """Serializa un Movimiento con sus detalles e item_nombre/item_codigo."""
    return {
        "id": mov.id,
        "tipo": mov.tipo,
        "fecha": mov.fecha,
        "numero_documento": mov.numero_documento,
        "proveedor": mov.proveedor,
        "destino": mov.destino,
        "supervisor": mov.supervisor,          # ✅ NUEVO
        "observacion": mov.observacion,
        "usuario_email": mov.usuario_email,
        "created_at": mov.created_at,
        "detalles": [
            {
                "id": d.id,
                "item_id": d.item_id,
                "cantidad": d.cantidad,
                "stock_anterior": d.stock_anterior,
                "stock_nuevo": d.stock_nuevo,
                "item_nombre": d.item_nombre,
                "item_codigo": d.item_codigo,
            }
            for d in (mov.detalles or [])
        ],
    }


def _ajustar_stock(db: Session, item: Item, cantidad: float, tipo: str) -> tuple[float, float]:
    """
    Ajusta el stock de un item según el tipo de movimiento.
    - entrada: suma
    - salida: resta (valida stock suficiente)
    Devuelve (stock_anterior, stock_nuevo).
    """
    stock_anterior = float(item.stock or 0)
    if tipo == "entrada":
        stock_nuevo = stock_anterior + float(cantidad)
    else:  # salida
        stock_nuevo = stock_anterior - float(cantidad)
        if stock_nuevo < 0:
            raise HTTPException(
                status_code=400,
                detail=f"Stock insuficiente para '{item.nombre}' (código {item.codigo}). "
                       f"Disponible: {stock_anterior}, solicitado: {cantidad}"
            )
    item.stock = stock_nuevo
    return stock_anterior, stock_nuevo


def _revertir_stock(db: Session, item: Item, cantidad: float, tipo: str) -> tuple[float, float]:
    """
    Revierte el efecto de un movimiento sobre el stock.
    - Si era entrada: resta
    - Si era salida: suma
    Devuelve (stock_anterior, stock_nuevo).
    """
    stock_anterior = float(item.stock or 0)
    if tipo == "entrada":
        stock_nuevo = stock_anterior - float(cantidad)
    else:  # salida
        stock_nuevo = stock_anterior + float(cantidad)
    item.stock = stock_nuevo
    return stock_anterior, stock_nuevo


# ============================================
# LISTAR MOVIMIENTOS
# ============================================
@router.get("/")
def get_movimientos(
    skip: int = 0,
    limit: int = 20,
    tipo: Optional[str] = None,
    fecha_desde: Optional[date] = None,
    fecha_hasta: Optional[date] = None,
    search: Optional[str] = None,
    supervisor: Optional[str] = None,       # ✅ NUEVO filtro opcional
    db: Session = Depends(get_db),
):
    """
    Lista movimientos con paginación y filtros.
    ✅ Nuevo filtro opcional por `supervisor`.
    """
    query = db.query(Movimiento).options(
        joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item)
    )

    if tipo:
        query = query.filter(Movimiento.tipo == tipo)
    if fecha_desde:
        query = query.filter(Movimiento.fecha >= fecha_desde)
    if fecha_hasta:
        query = query.filter(Movimiento.fecha <= fecha_hasta)
    if supervisor:
        query = query.filter(Movimiento.supervisor.ilike(f"%{supervisor}%"))
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                Movimiento.numero_documento.ilike(pattern),
                Movimiento.proveedor.ilike(pattern),
                Movimiento.destino.ilike(pattern),
                Movimiento.supervisor.ilike(pattern),   # ✅ NUEVO
                Movimiento.observacion.ilike(pattern),
            )
        )

    total = query.count()
    movs = (
        query.order_by(Movimiento.fecha.desc(), Movimiento.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return {
        "data": [_serialize_movimiento(m) for m in movs],
        "total": total,
        "skip": skip,
        "limit": limit,
        "pages": (total + limit - 1) // limit if limit else 1,
    }


# ============================================
# OBTENER UN MOVIMIENTO
# ============================================
@router.get("/{movimiento_id}")
def get_movimiento(movimiento_id: int, db: Session = Depends(get_db)):
    mov = (
        db.query(Movimiento)
        .options(joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item))
        .filter(Movimiento.id == movimiento_id)
        .first()
    )
    if not mov:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")
    return _serialize_movimiento(mov)


# ============================================
# CREAR MOVIMIENTO
# ============================================
@router.post("/", status_code=status.HTTP_201_CREATED)
def create_movimiento(
    payload: MovimientoCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Crea un movimiento con N detalles.
    ✅ Acepta `supervisor` (Jefe de Frente).
    """
    if not payload.detalles:
        raise HTTPException(status_code=400, detail="Debe incluir al menos un producto")

    if payload.tipo not in ("entrada", "salida"):
        raise HTTPException(status_code=400, detail="Tipo debe ser 'entrada' o 'salida'")

    if payload.tipo == "salida" and not payload.destino:
        raise HTTPException(status_code=400, detail="Destino (Capataz) es obligatorio en salidas")

    # Validar que no haya items duplicados en el payload
    item_ids = [d.item_id for d in payload.detalles]
    if len(item_ids) != len(set(item_ids)):
        raise HTTPException(status_code=400, detail="Hay productos duplicados en el movimiento")

    try:
        # 1) Crear cabecera
        mov = Movimiento(
            tipo=payload.tipo,
            fecha=payload.fecha or date.today(),
            numero_documento=payload.numero_documento,
            proveedor=payload.proveedor,
            destino=payload.destino,
            supervisor=payload.supervisor,      # ✅ NUEVO
            observacion=payload.observacion,
            usuario_email=payload.usuario_email,
        )
        db.add(mov)
        db.flush()  # para obtener mov.id

        # 2) Procesar cada detalle y ajustar stock
        for det in payload.detalles:
            if det.cantidad is None or det.cantidad <= 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Cantidad inválida para item_id {det.item_id}"
                )

            item = db.query(Item).filter(Item.id == det.item_id, Item.activo == True).first()
            if not item:
                raise HTTPException(
                    status_code=404,
                    detail=f"Producto no encontrado (item_id {det.item_id})"
                )

            stock_ant, stock_nue = _ajustar_stock(db, item, det.cantidad, payload.tipo)

            db.add(MovimientoDetalle(
                movimiento_id=mov.id,
                item_id=det.item_id,
                cantidad=det.cantidad,
                stock_anterior=stock_ant,
                stock_nuevo=stock_nue,
            ))

        db.commit()
        db.refresh(mov)

        registrar_auditoria(
            db=db,
            accion="crear",
            tabla="movimientos",
            registro_id=mov.id,
            campo=None,
            valor_anterior=None,
            valor_nuevo=f"Movimiento {mov.tipo} #{mov.id} con {len(payload.detalles)} producto(s)",
            usuario_email=payload.usuario_email,
            request=request,
        )

        # Recargar con relaciones para devolver detalle completo
        mov = (
            db.query(Movimiento)
            .options(joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item))
            .filter(Movimiento.id == mov.id)
            .first()
        )
        return _serialize_movimiento(mov)

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al crear movimiento: {str(e)}")


# ============================================
# ACTUALIZAR MOVIMIENTO
# ============================================
@router.put("/{movimiento_id}")
def update_movimiento(
    movimiento_id: int,
    payload: MovimientoUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Actualiza un movimiento.
    - Si `detalles` viene en el payload, se recalcula el stock:
        1) se revierte el efecto del movimiento original
        2) se aplica el efecto de los nuevos detalles
    - Si `detalles` NO viene, solo se actualizan los campos de cabecera
      (incluido `supervisor`) y NO se toca el stock.
    """
    mov = (
        db.query(Movimiento)
        .options(joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item))
        .filter(Movimiento.id == movimiento_id)
        .first()
    )
    if not mov:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    update_data = payload.model_dump(exclude_unset=True)
    detalles_nuevos = update_data.pop("detalles", None)

    # Validar tipo si viene
    if "tipo" in update_data and update_data["tipo"] not in ("entrada", "salida"):
        raise HTTPException(status_code=400, detail="Tipo debe ser 'entrada' o 'salida'")

    try:
        tipo_original = mov.tipo

        # 1) Actualizar cabecera (incluye supervisor si viene)
        for field, value in update_data.items():
            setattr(mov, field, value)

        # 2) Si vienen detalles, recalcular stock
        if detalles_nuevos is not None:
            if len(detalles_nuevos) == 0:
                raise HTTPException(
                    status_code=400,
                    detail="Si envías detalles, debe haber al menos uno. "
                           "Para eliminar el movimiento usa DELETE."
                )

            # Validar duplicados
            ids_nuevos = [d.item_id for d in detalles_nuevos]
            if len(ids_nuevos) != len(set(ids_nuevos)):
                raise HTTPException(status_code=400, detail="Productos duplicados en detalles")

            # 2a) Revertir stock del movimiento original
            for det_viejo in list(mov.detalles):
                item = db.query(Item).filter(Item.id == det_viejo.item_id).first()
                if item:
                    _revertir_stock(db, item, det_viejo.cantidad, tipo_original)

            # 2b) Eliminar detalles viejos
            for det_viejo in list(mov.detalles):
                db.delete(det_viejo)
            db.flush()

            # 2c) Aplicar nuevos detalles con el tipo (posiblemente actualizado)
            tipo_final = mov.tipo
            for det in detalles_nuevos:
                if det.cantidad is None or det.cantidad <= 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Cantidad inválida para item_id {det.item_id}"
                    )
                item = db.query(Item).filter(Item.id == det.item_id, Item.activo == True).first()
                if not item:
                    raise HTTPException(
                        status_code=404,
                        detail=f"Producto no encontrado (item_id {det.item_id})"
                    )
                stock_ant, stock_nue = _ajustar_stock(db, item, det.cantidad, tipo_final)
                db.add(MovimientoDetalle(
                    movimiento_id=mov.id,
                    item_id=det.item_id,
                    cantidad=det.cantidad,
                    stock_anterior=stock_ant,
                    stock_nuevo=stock_nue,
                ))

        db.commit()

        registrar_auditoria(
            db=db,
            accion="editar",
            tabla="movimientos",
            registro_id=mov.id,
            campo=None,
            valor_anterior=None,
            valor_nuevo=f"Movimiento #{mov.id} actualizado",
            usuario_email=update_data.get("usuario_email"),
            request=request,
        )

        mov = (
            db.query(Movimiento)
            .options(joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item))
            .filter(Movimiento.id == mov.id)
            .first()
        )
        return _serialize_movimiento(mov)

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al actualizar movimiento: {str(e)}")


# ============================================
# ELIMINAR MOVIMIENTO (revierte stock)
# ============================================
@router.delete("/{movimiento_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_movimiento(
    movimiento_id: int,
    request: Request,
    db: Session = Depends(get_db),
):
    mov = (
        db.query(Movimiento)
        .options(joinedload(Movimiento.detalles))
        .filter(Movimiento.id == movimiento_id)
        .first()
    )
    if not mov:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    try:
        # Revertir stock de cada detalle
        for det in list(mov.detalles):
            item = db.query(Item).filter(Item.id == det.item_id).first()
            if item:
                _revertir_stock(db, item, det.cantidad, mov.tipo)

        db.delete(mov)
        db.commit()

        registrar_auditoria(
            db=db,
            accion="eliminar",
            tabla="movimientos",
            registro_id=movimiento_id,
            campo=None,
            valor_anterior=f"Movimiento {mov.tipo} #{movimiento_id}",
            valor_nuevo=None,
            usuario_email=None,
            request=request,
        )

        return None

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al eliminar movimiento: {str(e)}")
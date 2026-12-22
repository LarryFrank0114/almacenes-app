from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from typing import Optional
from datetime import date

from ..core.database import get_db
from ..models.item import Item
from ..models.movimiento import Movimiento, MovimientoDetalle
from ..schemas.movimiento import (
    MovimientoCreate,
    MovimientoUpdate,
    MovimientoResponse,
    MovimientoDetalleResponse
)

router = APIRouter(prefix="/movimientos", tags=["Movimientos"])


@router.post("/", response_model=MovimientoResponse, status_code=status.HTTP_201_CREATED)
def create_movimiento(movimiento: MovimientoCreate, db: Session = Depends(get_db)):
    """
    Registra un movimiento con N productos en una sola transacción.
    Actualiza el stock de cada producto automáticamente.
    Si algo falla, toda la operación se revierte (rollback).
    """
    if movimiento.tipo not in ['entrada', 'salida']:
        raise HTTPException(status_code=400, detail="Tipo debe ser 'entrada' o 'salida'")

    if not movimiento.detalles or len(movimiento.detalles) == 0:
        raise HTTPException(status_code=400, detail="Debe incluir al menos un producto")

    try:
        db_movimiento = Movimiento(
            tipo=movimiento.tipo,
            fecha=movimiento.fecha or date.today(),
            numero_documento=movimiento.numero_documento,
            proveedor=movimiento.proveedor if movimiento.tipo == 'entrada' else None,
            destino=movimiento.destino if movimiento.tipo == 'salida' else None,
            observacion=movimiento.observacion,
            usuario_email=movimiento.usuario_email,
        )
        db.add(db_movimiento)
        db.flush()

        for detalle in movimiento.detalles:
            db_item = db.query(Item).filter(Item.id == detalle.item_id).first()
            if not db_item:
                raise HTTPException(
                    status_code=404,
                    detail=f"Producto con ID {detalle.item_id} no encontrado"
                )

            cantidad_con_signo = detalle.cantidad if movimiento.tipo == 'entrada' else -detalle.cantidad
            stock_anterior = db_item.stock or 0
            stock_nuevo = stock_anterior + cantidad_con_signo

            if stock_nuevo < 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Stock insuficiente para {db_item.nombre}. "
                           f"Stock actual: {stock_anterior}, solicitado: {detalle.cantidad}"
                )

            db_item.stock = stock_nuevo

            db_detalle = MovimientoDetalle(
                movimiento_id=db_movimiento.id,
                item_id=detalle.item_id,
                cantidad=detalle.cantidad,
                stock_anterior=stock_anterior,
                stock_nuevo=stock_nuevo,
            )
            db.add(db_detalle)

        db.commit()
        db.refresh(db_movimiento)

        db_movimiento = db.query(Movimiento).options(
            joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item)
        ).filter(Movimiento.id == db_movimiento.id).first()

        return db_movimiento

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al registrar movimiento: {str(e)}")


@router.get("/")
def get_movimientos(
    skip: int = 0,
    limit: int = 50,
    tipo: Optional[str] = None,
    fecha_desde: Optional[date] = None,
    fecha_hasta: Optional[date] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Movimiento).options(
        joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item)
    )

    if tipo:
        query = query.filter(Movimiento.tipo == tipo)
    if fecha_desde:
        query = query.filter(Movimiento.fecha >= fecha_desde)
    if fecha_hasta:
        query = query.filter(Movimiento.fecha <= fecha_hasta)
    if search:
        query = query.filter(
            (Movimiento.numero_documento.ilike(f"%{search}%")) |
            (Movimiento.proveedor.ilike(f"%{search}%")) |
            (Movimiento.destino.ilike(f"%{search}%")) |
            (Movimiento.observacion.ilike(f"%{search}%"))
        )

    total = query.count()
    movimientos = query.order_by(Movimiento.fecha.desc(), Movimiento.id.desc()).offset(skip).limit(limit).all()

    return {
        "data": [MovimientoResponse.model_validate(m) for m in movimientos],
        "total": total,
        "skip": skip,
        "limit": limit,
        "pages": (total + limit - 1) // limit
    }


@router.get("/{movimiento_id}", response_model=MovimientoResponse)
def get_movimiento(movimiento_id: int, db: Session = Depends(get_db)):
    movimiento = db.query(Movimiento).options(
        joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item)
    ).filter(Movimiento.id == movimiento_id).first()

    if not movimiento:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    return movimiento


@router.put("/{movimiento_id}", response_model=MovimientoResponse)
def update_movimiento(
    movimiento_id: int,
    movimiento_update: MovimientoUpdate,
    db: Session = Depends(get_db)
):
    """
    Actualiza un movimiento existente.
    - Si NO se envían detalles, solo actualiza campos generales (fecha, documento, etc.)
      y NO toca el stock.
    - Si SÍ se envían detalles, revierte el stock anterior y aplica el nuevo.
    """
    db_movimiento = db.query(Movimiento).options(
        joinedload(Movimiento.detalles)
    ).filter(Movimiento.id == movimiento_id).first()

    if not db_movimiento:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    try:
        update_data = movimiento_update.model_dump(exclude_unset=True)

        # ✅ Detectar si se están enviando detalles
        detalles_enviados = movimiento_update.detalles
        hay_cambio_detalles = detalles_enviados is not None and len(detalles_enviados) > 0

        # ✅ Solo revertir stock si hay detalles nuevos que aplicar
        if hay_cambio_detalles:
            for detalle in db_movimiento.detalles:
                db_item = db.query(Item).filter(Item.id == detalle.item_id).first()
                if db_item:
                    if db_movimiento.tipo == 'entrada':
                        db_item.stock = (db_item.stock or 0) - detalle.cantidad
                    else:
                        db_item.stock = (db_item.stock or 0) + detalle.cantidad

            # ✅ CRÍTICO: Forzar flush para que el stock revertido se persista en la sesión
            db.flush()

        # Actualizar tipo
        if 'tipo' in update_data:
            if update_data['tipo'] not in ['entrada', 'salida']:
                raise HTTPException(status_code=400, detail="Tipo debe ser 'entrada' o 'salida'")
            db_movimiento.tipo = update_data['tipo']

        # Limpiar campos según tipo
        tipo_final = update_data.get('tipo', db_movimiento.tipo)
        if tipo_final == 'entrada':
            db_movimiento.proveedor = update_data.get('proveedor', db_movimiento.proveedor)
            db_movimiento.destino = None
        elif tipo_final == 'salida':
            db_movimiento.destino = update_data.get('destino', db_movimiento.destino)
            db_movimiento.proveedor = None

        if 'fecha' in update_data:
            db_movimiento.fecha = update_data['fecha']
        if 'numero_documento' in update_data:
            db_movimiento.numero_documento = update_data['numero_documento']
        if 'observacion' in update_data:
            db_movimiento.observacion = update_data['observacion']
        if 'usuario_email' in update_data:
            db_movimiento.usuario_email = update_data['usuario_email']

        # ✅ Solo aplicar nuevos detalles si se enviaron
        if hay_cambio_detalles:
            # Borrar detalles viejos
            for detalle in db_movimiento.detalles:
                db.delete(detalle)
            db.flush()

            # Crear nuevos detalles y aplicar stock
            for detalle_new in detalles_enviados:
                db_item = db.query(Item).filter(Item.id == detalle_new.item_id).first()
                if not db_item:
                    raise HTTPException(status_code=404, detail=f"Producto ID {detalle_new.item_id} no encontrado")

                cantidad_con_signo = detalle_new.cantidad if db_movimiento.tipo == 'entrada' else -detalle_new.cantidad
                stock_anterior = db_item.stock or 0
                stock_nuevo = stock_anterior + cantidad_con_signo

                if stock_nuevo < 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Stock insuficiente para {db_item.nombre}. "
                               f"Actual: {stock_anterior}, solicitado: {detalle_new.cantidad}"
                    )

                db_item.stock = stock_nuevo

                db_detalle = MovimientoDetalle(
                    movimiento_id=db_movimiento.id,
                    item_id=detalle_new.item_id,
                    cantidad=detalle_new.cantidad,
                    stock_anterior=stock_anterior,
                    stock_nuevo=stock_nuevo,
                )
                db.add(db_detalle)

        db.commit()
        db.refresh(db_movimiento)

        db_movimiento = db.query(Movimiento).options(
            joinedload(Movimiento.detalles).joinedload(MovimientoDetalle.item)
        ).filter(Movimiento.id == movimiento_id).first()

        return db_movimiento

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al actualizar movimiento: {str(e)}")


@router.delete("/{movimiento_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_movimiento(movimiento_id: int, db: Session = Depends(get_db)):
    movimiento = db.query(Movimiento).options(
        joinedload(Movimiento.detalles)
    ).filter(Movimiento.id == movimiento_id).first()

    if not movimiento:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    try:
        for detalle in movimiento.detalles:
            db_item = db.query(Item).filter(Item.id == detalle.item_id).first()
            if db_item:
                if movimiento.tipo == 'entrada':
                    db_item.stock = (db_item.stock or 0) - detalle.cantidad
                else:
                    db_item.stock = (db_item.stock or 0) + detalle.cantidad

        db.delete(movimiento)
        db.commit()
        return None
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al eliminar: {str(e)}")
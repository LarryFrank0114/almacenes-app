from fastapi import APIRouter, Depends, HTTPException, status, Query, Request, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from typing import Optional, List
from openpyxl import load_workbook
import io

from ..core.database import get_db
from ..models.cuadrilla import Cuadrilla
from ..schemas.cuadrilla import (
    CuadrillaResponse,
    CuadrillaCreate,
    CuadrillaUpdate,
)
from ..utils.audit_helper import registrar_auditoria

router = APIRouter(prefix="/cuadrillas", tags=["Cuadrillas"])


# ============================================
# HELPERS
# ============================================
def _norm(s):
    """Normaliza un valor de celda a string limpio."""
    if s is None:
        return None
    v = str(s).strip()
    return v if v else None


def _find_col(headers, posibles, excluir=None):
    """
    Busca un índice de columna en headers.
    1) Match exacto normalizado
    2) Match por substring respetando exclusiones
    """
    excluir = excluir or []
    hnorm = [str(h).strip().lower() if h is not None else "" for h in headers]

    # 1) exacto
    for nombre in posibles:
        n = nombre.lower()
        for idx, h in enumerate(hnorm):
            if h == n:
                return idx

    # 2) substring
    for nombre in posibles:
        n = nombre.lower()
        for idx, h in enumerate(hnorm):
            if n in h:
                if any(ex in h for ex in excluir):
                    continue
                return idx
    return None


# ============================================
# LISTAR / BUSCAR
# ============================================
@router.get("/")
def get_cuadrillas(
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = None,
    supervisor: Optional[str] = None,
    categoria_red: Optional[str] = None,
    solo_activos: bool = True,
    db: Session = Depends(get_db),
):
    """
    Lista cuadrillas con filtros.
    - search: coincide en capataz, supervisor, codigo_frente o sector
    - supervisor: filtro exacto (case-insensitive) por Jefe de Frente
    - categoria_red: filtro exacto (Redes Secundarias, etc.)
    """
    q = db.query(Cuadrilla)

    if solo_activos:
        q = q.filter(Cuadrilla.activo == True)

    if supervisor:
        q = q.filter(func.lower(Cuadrilla.supervisor) == supervisor.strip().lower())

    if categoria_red:
        q = q.filter(func.lower(Cuadrilla.categoria_red) == categoria_red.strip().lower())

    if search:
        pattern = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Cuadrilla.capataz.ilike(pattern),
                Cuadrilla.supervisor.ilike(pattern),
                Cuadrilla.codigo_frente.ilike(pattern),
                Cuadrilla.sector.ilike(pattern),
            )
        )

    total = q.count()
    rows = q.order_by(Cuadrilla.capataz.asc()).offset(skip).limit(limit).all()

    return {
        "data": [CuadrillaResponse.model_validate(r) for r in rows],
        "total": total,
        "skip": skip,
        "limit": limit,
        "pages": (total + limit - 1) // limit if limit else 1,
    }


# ============================================
# ✅ ENDPOINT PARA AUTOCOMPLETE (ligero)
# ============================================
@router.get("/autocomplete")
def autocomplete_cuadrillas(
    q: Optional[str] = Query(None, description="Texto a buscar (capataz o supervisor)"),
    campo: Optional[str] = Query(
        "capataz",
        description="Qué campo autocompletar: 'capataz' o 'supervisor'"
    ),
    limit: int = 30,
    db: Session = Depends(get_db),
):
    """
    Devuelve valores únicos para autocompletar.
    - campo='capataz'   → devuelve capataces únicos
    - campo='supervisor' → devuelve supervisores únicos
    
    Respuesta:
    {
        "campo": "capataz",
        "items": [
            {"valor": "Juan Pérez", "supervisor": "Angelo Paredes", "categoria_red": "Redes Secundarias"},
            ...
        ]
    }
    """
    campo = (campo or "capataz").strip().lower()
    if campo not in ("capataz", "supervisor"):
        raise HTTPException(
            status_code=400,
            detail="campo debe ser 'capataz' o 'supervisor'"
        )

    q_db = db.query(Cuadrilla).filter(Cuadrilla.activo == True)

    if q:
        pat = f"%{q.strip()}%"
        if campo == "capataz":
            q_db = q_db.filter(Cuadrilla.capataz.ilike(pat))
        else:
            q_db = q_db.filter(Cuadrilla.supervisor.ilike(pat))

    # Traer todos los candidatos y deduplicar en Python
    rows = q_db.order_by(Cuadrilla.capataz.asc()).limit(500).all()

    seen = set()
    items = []
    for r in rows:
        val = r.capataz if campo == "capataz" else r.supervisor
        if not val:
            continue
        key = val.strip().lower()
        if key in seen:
            continue
        seen.add(key)
        items.append({
            "valor": val.strip(),
            "supervisor": r.supervisor,
            "categoria_red": r.categoria_red,
            "codigo_frente": r.codigo_frente,
        })
        if len(items) >= limit:
            break

    return {"campo": campo, "items": items}


# ============================================
# OBTENER UNA
# ============================================
@router.get("/{cuadrilla_id}", response_model=CuadrillaResponse)
def get_cuadrilla(cuadrilla_id: int, db: Session = Depends(get_db)):
    row = db.query(Cuadrilla).filter(Cuadrilla.id == cuadrilla_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Cuadrilla no encontrada")
    return row


# ============================================
# CREAR
# ============================================
@router.post("/", response_model=CuadrillaResponse, status_code=status.HTTP_201_CREATED)
def create_cuadrilla(
    payload: CuadrillaCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    if not payload.capataz or not payload.capataz.strip():
        raise HTTPException(status_code=400, detail="capataz es obligatorio")

    row = Cuadrilla(
        capataz=payload.capataz.strip(),
        contacto=payload.contacto,
        supervisor=payload.supervisor.strip() if payload.supervisor else None,
        codigo_frente=payload.codigo_frente,
        contacto_jefe=payload.contacto_jefe,
        categoria_red=payload.categoria_red,
        sector=payload.sector,
        socio=payload.socio,
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    registrar_auditoria(
        db=db,
        accion="crear",
        tabla="cuadrillas",
        registro_id=row.id,
        campo=None,
        valor_anterior=None,
        valor_nuevo=f"Cuadrilla '{row.capataz}' (supervisor: {row.supervisor})",
        usuario_email=None,
        request=request,
    )
    return row


# ============================================
# ACTUALIZAR
# ============================================
@router.put("/{cuadrilla_id}", response_model=CuadrillaResponse)
def update_cuadrilla(
    cuadrilla_id: int,
    payload: CuadrillaUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    row = db.query(Cuadrilla).filter(Cuadrilla.id == cuadrilla_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Cuadrilla no encontrada")

    data = payload.model_dump(exclude_unset=True)
    if "capataz" in data and (not data["capataz"] or not data["capataz"].strip()):
        raise HTTPException(status_code=400, detail="capataz no puede estar vacío")

    anterior = f"{row.capataz} / {row.supervisor}"
    for k, v in data.items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)

    registrar_auditoria(
        db=db,
        accion="editar",
        tabla="cuadrillas",
        registro_id=row.id,
        campo=None,
        valor_anterior=anterior,
        valor_nuevo=f"{row.capataz} / {row.supervisor}",
        usuario_email=None,
        request=request,
    )
    return row


# ============================================
# ELIMINAR (soft delete)
# ============================================
@router.delete("/{cuadrilla_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cuadrilla(
    cuadrilla_id: int,
    request: Request,
    db: Session = Depends(get_db),
):
    row = db.query(Cuadrilla).filter(Cuadrilla.id == cuadrilla_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Cuadrilla no encontrada")

    row.activo = False
    db.commit()

    registrar_auditoria(
        db=db,
        accion="eliminar",
        tabla="cuadrillas",
        registro_id=cuadrilla_id,
        campo=None,
        valor_anterior=f"Cuadrilla '{row.capataz}'",
        valor_nuevo=None,
        usuario_email=None,
        request=request,
    )
    return None


# ============================================
# ✅ IMPORTAR DESDE EXCEL (MASTER DE CUADRILLAS)
# ============================================
@router.post("/import-excel")
async def import_cuadrillas_excel(
    file: UploadFile = File(...),
    request: Request = None,
    db: Session = Depends(get_db),
):
    """
    Importa la hoja 'MASTER DE CUADRILLAS' desde un Excel.

    Columnas esperadas (match flexible, case-insensitive):
        - Nombre de Capataz   → capataz
        - Contacto            → contacto
        - Jefe frente         → supervisor
        - Código Frente       → codigo_frente
        - Contacto jefe       → contacto_jefe
        - Categoría Red       → categoria_red
        - Sector              → sector
        - Socio               → socio

    Estrategia: UPSERT por (capataz, codigo_frente).
    - Si existe → actualiza los campos no vacíos
    - Si no existe → crea
    """
    filename = (file.filename or "").lower()
    if not filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Solo se aceptan Excel (.xlsx, .xls)")

    try:
        contents = await file.read()
        wb = load_workbook(io.BytesIO(contents), data_only=True)

        # Buscar la hoja de cuadrillas
        sheet = None
        for name in wb.sheetnames:
            if "cuadrilla" in name.lower():
                sheet = wb[name]
                break
        if sheet is None:
            # fallback: primera hoja
            sheet = wb[wb.sheetnames[0]]

        # Buscar fila de encabezados (contiene "capataz")
        headers = None
        header_row_idx = 0
        for row_idx, row in enumerate(sheet.iter_rows(min_row=1, max_row=30, values_only=True), start=1):
            if not row:
                continue
            vals = [str(v).strip().lower() if v is not None else "" for v in row]
            if any("capataz" in v for v in vals):
                headers = list(row)
                header_row_idx = row_idx
                break

        if not headers:
            raise HTTPException(
                status_code=400,
                detail=f"No se encontró una fila con columna 'Capataz' en la hoja '{sheet.title}'"
            )

        # Índices de columnas (match flexible)
        idx_capataz = _find_col(headers, ["nombre de capataz", "capataz", "nombre capataz"])
        idx_contacto = _find_col(headers, ["contacto", "celular", "telefono", "teléfono"], excluir=["jefe"])
        idx_supervisor = _find_col(headers, ["jefe frente", "jefe de frente", "supervisor"])
        idx_codigo_frente = _find_col(headers, ["codigo frente", "código frente", "cod frente", "codigo de frente"])
        idx_contacto_jefe = _find_col(headers, ["contacto jefe", "contacto del jefe", "tel jefe"])
        idx_categoria = _find_col(headers, ["categoria red", "categoría red", "categoria", "categoría"])
        idx_sector = _find_col(headers, ["sector"])
        idx_socio = _find_col(headers, ["socio"])

        if idx_capataz is None:
            raise HTTPException(
                status_code=400,
                detail=f"No se encontró la columna de Capataz. Cabeceras: {headers}"
            )

        creados = 0
        actualizados = 0
        omitidos = 0
        errores = []

        for row in sheet.iter_rows(min_row=header_row_idx + 1, values_only=True):
            try:
                if not row or all(v is None for v in row):
                    continue

                capataz = _norm(row[idx_capataz] if idx_capataz < len(row) else None)
                if not capataz:
                    omitidos += 1
                    continue

                # Ignorar filas de encabezado repetidas o totales
                low = capataz.lower()
                if low in ("capataz", "nombre de capataz", "total"):
                    continue

                contacto = _norm(row[idx_contacto]) if idx_contacto is not None and idx_contacto < len(row) else None
                supervisor = _norm(row[idx_supervisor]) if idx_supervisor is not None and idx_supervisor < len(row) else None
                codigo_frente = _norm(row[idx_codigo_frente]) if idx_codigo_frente is not None and idx_codigo_frente < len(row) else None
                contacto_jefe = _norm(row[idx_contacto_jefe]) if idx_contacto_jefe is not None and idx_contacto_jefe < len(row) else None
                categoria_red = _norm(row[idx_categoria]) if idx_categoria is not None and idx_categoria < len(row) else None
                sector = _norm(row[idx_sector]) if idx_sector is not None and idx_sector < len(row) else None
                socio = _norm(row[idx_socio]) if idx_socio is not None and idx_socio < len(row) else None

                # Buscar existente por (capataz, codigo_frente)
                q = db.query(Cuadrilla).filter(func.lower(Cuadrilla.capataz) == capataz.lower())
                if codigo_frente:
                    q = q.filter(func.lower(Cuadrilla.codigo_frente) == codigo_frente.lower())
                else:
                    q = q.filter(Cuadrilla.codigo_frente.is_(None))

                existing = q.first()

                if existing:
                    # Actualizar solo campos no vacíos
                    cambios = False
                    for attr, val in [
                        ("contacto", contacto),
                        ("supervisor", supervisor),
                        ("codigo_frente", codigo_frente),
                        ("contacto_jefe", contacto_jefe),
                        ("categoria_red", categoria_red),
                        ("sector", sector),
                        ("socio", socio),
                    ]:
                        if val is not None and getattr(existing, attr) != val:
                            setattr(existing, attr, val)
                            cambios = True
                    if cambios:
                        actualizados += 1
                    else:
                        omitidos += 1
                else:
                    db.add(Cuadrilla(
                        capataz=capataz,
                        contacto=contacto,
                        supervisor=supervisor,
                        codigo_frente=codigo_frente,
                        contacto_jefe=contacto_jefe,
                        categoria_red=categoria_red,
                        sector=sector,
                        socio=socio,
                        activo=True,
                    ))
                    creados += 1

            except Exception as e:
                errores.append(f"Fila con capataz '{row[idx_capataz] if idx_capataz < len(row) else '?'}': {str(e)}")

        db.commit()

        registrar_auditoria(
            db=db,
            accion="importar",
            tabla="cuadrillas",
            registro_id=None,
            campo="import_excel",
            valor_anterior=None,
            valor_nuevo=f"Cuadrillas importadas: {creados} creadas, {actualizados} actualizadas, {omitidos} omitidas",
            usuario_email=None,
            request=request,
        )

        return {
            "message": "Importación completada",
            "creados": creados,
            "actualizados": actualizados,
            "omitidos": omitidos,
            "errores": len(errores),
            "detalle_errores": errores[:20],
            "hoja": sheet.title,
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error al importar Excel: {str(e)}")


# ============================================
# ✅ ESTADÍSTICAS (útil para el frontend)
# ============================================
@router.get("/stats/summary")
def cuadrillas_stats(db: Session = Depends(get_db)):
    """
    Devuelve un resumen:
    - total cuadrillas activas
    - por categoría_red
    - por supervisor (top)
    """
    base = db.query(Cuadrilla).filter(Cuadrilla.activo == True)
    total = base.count()

    # Por categoría
    por_categoria_q = (
        db.query(Cuadrilla.categoria_red, func.count(Cuadrilla.id))
        .filter(Cuadrilla.activo == True)
        .group_by(Cuadrilla.categoria_red)
        .all()
    )
    por_categoria = [
        {"categoria": c or "Sin categoría", "total": n}
        for c, n in por_categoria_q
    ]

    # Por supervisor
    por_supervisor_q = (
        db.query(Cuadrilla.supervisor, func.count(Cuadrilla.id))
        .filter(Cuadrilla.activo == True)
        .group_by(Cuadrilla.supervisor)
        .order_by(func.count(Cuadrilla.id).desc())
        .all()
    )
    por_supervisor = [
        {"supervisor": s or "Sin supervisor", "total": n}
        for s, n in por_supervisor_q
    ]

    return {
        "total": total,
        "por_categoria": por_categoria,
        "por_supervisor": por_supervisor,
    }
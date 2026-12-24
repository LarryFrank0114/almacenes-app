from fastapi import APIRouter, Depends, HTTPException, status, Request, Query
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from typing import Optional, List
from datetime import date

from ..core.database import get_db
from ..models.tope_supervisor import TopeSupervisor
from ..models.item import Item
from ..schemas.tope_supervisor import (
    TopeSupervisorCreate,
    TopeSupervisorUpdate,
    TopeSupervisorResponse,
)
from ..utils.audit_helper import registrar_auditoria

router = APIRouter(prefix="/topes-supervisor", tags=["Topes Supervisor"])


def _serialize_tope(t: TopeSupervisor) -> dict:
    return {
        "id": t.id,
        "supervisor": t.supervisor,
        "item_id": t.item_id,
        "cantidad_max": t.cantidad_max,
        "activo": t.activo,
        "item_nombre": t.item.nombre if t.item else None,
        "item_codigo": t.item.codigo if t.item else None,
        "unidad_medida": t.item.unidad_medida if t.item else None,
        "created_at": t.created_at,
        "updated_at": t.updated_at,
    }


@router.get("/")
def get_topes(
    skip: int = 0,
    limit: int = 200,
    supervisor: Optional[str] = None,
    item_id: Optional[int] = None,
    solo_activos: bool = True,
    db: Session = Depends(get_db),
):
    q = db.query(TopeSupervisor).options(joinedload(TopeSupervisor.item))

    if solo_activos:
        q = q.filter(TopeSupervisor.activo == True)
    if supervisor:
        q = q.filter(func.lower(TopeSupervisor.supervisor) == supervisor.strip().lower())
    if item_id:
        q = q.filter(TopeSupervisor.item_id == item_id)

    total = q.count()
    rows = (
        q.order_by(TopeSupervisor.supervisor.asc(), TopeSupervisor.item_id.asc())
        .offset(skip).limit(limit).all()
    )

    return {
        "data": [_serialize_tope(r) for r in rows],
        "total": total,
        "skip": skip,
        "limit": limit,
        "pages": (total + limit - 1) // limit if limit else 1,
    }


@router.get("/supervisores")
def get_supervisores_con_topes(db: Session = Depends(get_db)):
    """Lista supervisores únicos que tienen al menos un tope configurado."""
    rows = (
        db.query(TopeSupervisor.supervisor)
        .filter(TopeSupervisor.activo == True)
        .distinct()
        .order_by(TopeSupervisor.supervisor.asc())
        .all()
    )
    return {"supervisores": [r[0] for r in rows if r[0]]}


@router.post("/", response_model=dict, status_code=status.HTTP_201_CREATED)
def create_tope(
    payload: TopeSupervisorCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    if not payload.supervisor or not payload.supervisor.strip():
        raise HTTPException(status_code=400, detail="supervisor es obligatorio")
    if payload.cantidad_max is None or payload.cantidad_max <= 0:
        raise HTTPException(status_code=400, detail="cantidad_max debe ser mayor a 0")

    item = db.query(Item).filter(Item.id == payload.item_id, Item.activo == True).first()
    if not item:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    # Evitar duplicado (supervisor + item_id)
    existing = (
        db.query(TopeSupervisor)
        .filter(
            func.lower(TopeSupervisor.supervisor) == payload.supervisor.strip().lower(),
            TopeSupervisor.item_id == payload.item_id,
        )
        .first()
    )
    if existing:
        # Si existía inactivo, reactivar y actualizar cantidad
        existing.cantidad_max = payload.cantidad_max
        existing.supervisor = payload.supervisor.strip()
        existing.activo = True
        db.commit()
        db.refresh(existing)
        existing = db.query(TopeSupervisor).options(joinedload(TopeSupervisor.item)).filter(TopeSupervisor.id == existing.id).first()
        return _serialize_tope(existing)

    tope = TopeSupervisor(
        supervisor=payload.supervisor.strip(),
        item_id=payload.item_id,
        cantidad_max=payload.cantidad_max,
        activo=True,
    )
    db.add(tope)
    db.commit()
    db.refresh(tope)

    registrar_auditoria(
        db=db,
        accion="crear",
        tabla="topes_supervisor",
        registro_id=tope.id,
        campo=None,
        valor_anterior=None,
        valor_nuevo=f"Tope {tope.supervisor} · item {tope.item_id} = {tope.cantidad_max}",
        usuario_email=None,
        request=request,
    )
    tope = db.query(TopeSupervisor).options(joinedload(TopeSupervisor.item)).filter(TopeSupervisor.id == tope.id).first()
    return _serialize_tope(tope)


@router.put("/{tope_id}")
def update_tope(
    tope_id: int,
    payload: TopeSupervisorUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    tope = db.query(TopeSupervisor).filter(TopeSupervisor.id == tope_id).first()
    if not tope:
        raise HTTPException(status_code=404, detail="Tope no encontrado")

    data = payload.model_dump(exclude_unset=True)
    if "cantidad_max" in data and (data["cantidad_max"] is None or data["cantidad_max"] <= 0):
        raise HTTPException(status_code=400, detail="cantidad_max debe ser mayor a 0")

    for k, v in data.items():
        setattr(tope, k, v)
    db.commit()
    db.refresh(tope)

    registrar_auditoria(
        db=db,
        accion="editar",
        tabla="topes_supervisor",
        registro_id=tope.id,
        campo=None,
        valor_anterior=None,
        valor_nuevo=f"Tope actualizado: {tope.supervisor} · item {tope.item_id} = {tope.cantidad_max}",
        usuario_email=None,
        request=request,
    )
    tope = db.query(TopeSupervisor).options(joinedload(TopeSupervisor.item)).filter(TopeSupervisor.id == tope.id).first()
    return _serialize_tope(tope)


@router.delete("/{tope_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tope(
    tope_id: int,
    request: Request,
    db: Session = Depends(get_db),
):
    tope = db.query(TopeSupervisor).filter(TopeSupervisor.id == tope_id).first()
    if not tope:
        raise HTTPException(status_code=404, detail="Tope no encontrado")

    tope.activo = False
    db.commit()

    registrar_auditoria(
        db=db,
        accion="eliminar",
        tabla="topes_supervisor",
        registro_id=tope_id,
        campo=None,
        valor_anterior=f"Tope {tope.supervisor} · item {tope.item_id}",
        valor_nuevo=None,
        usuario_email=None,
        request=request,
    )
    return None
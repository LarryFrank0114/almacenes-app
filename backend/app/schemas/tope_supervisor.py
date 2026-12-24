from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


class TopeSupervisorBase(BaseModel):
    supervisor: str
    item_id: int
    cantidad_max: float
    activo: Optional[bool] = True


class TopeSupervisorCreate(TopeSupervisorBase):
    pass


class TopeSupervisorUpdate(BaseModel):
    supervisor: Optional[str] = None
    item_id: Optional[int] = None
    cantidad_max: Optional[float] = None
    activo: Optional[bool] = None


class TopeSupervisorResponse(TopeSupervisorBase):
    id: int
    item_nombre: Optional[str] = None
    item_codigo: Optional[str] = None
    unidad_medida: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ============================================
# REPORTE DIARIO POR SUPERVISOR
# ============================================
class ReporteSupervisorItem(BaseModel):
    item_id: int
    item_nombre: str
    item_codigo: str
    unidad_medida: Optional[str] = None
    salida_hoy: float
    tope: Optional[float] = None
    porcentaje: Optional[float] = None
    estado: str  # 'OK', 'CERCA', 'EXCEDIDO', 'SIN_TOPE'


class ReporteSupervisorResumen(BaseModel):
    supervisor: str
    total_items: int
    total_salidas: float
    alertas_cerca: int
    alertas_excedido: int
    sin_tope: int
    items: List[ReporteSupervisorItem]


class ReporteDiarioResponse(BaseModel):
    fecha: str
    supervisores: List[ReporteSupervisorResumen]
    total_alertas: int
    alertas_criticas: int
from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


# ============================================
# CUADRILLA - RESPONSE
# ============================================
class CuadrillaResponse(BaseModel):
    id: int
    capataz: str
    contacto: Optional[str] = None
    supervisor: Optional[str] = None
    codigo_frente: Optional[str] = None
    contacto_jefe: Optional[str] = None
    categoria_red: Optional[str] = None
    sector: Optional[str] = None
    socio: Optional[str] = None
    activo: bool = True
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ============================================
# CUADRILLA - CREATE / UPDATE
# ============================================
class CuadrillaCreate(BaseModel):
    capataz: str
    contacto: Optional[str] = None
    supervisor: Optional[str] = None
    codigo_frente: Optional[str] = None
    contacto_jefe: Optional[str] = None
    categoria_red: Optional[str] = None
    sector: Optional[str] = None
    socio: Optional[str] = None


class CuadrillaUpdate(BaseModel):
    capataz: Optional[str] = None
    contacto: Optional[str] = None
    supervisor: Optional[str] = None
    codigo_frente: Optional[str] = None
    contacto_jefe: Optional[str] = None
    categoria_red: Optional[str] = None
    sector: Optional[str] = None
    socio: Optional[str] = None
    activo: Optional[bool] = None
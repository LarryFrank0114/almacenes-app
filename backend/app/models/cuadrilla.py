from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.sql import func
from ..core.database import Base


class Cuadrilla(Base):
    __tablename__ = "cuadrillas"

    id = Column(Integer, primary_key=True, index=True)
    capataz = Column(String(200), nullable=False, index=True)
    contacto = Column(String(100), nullable=True)
    supervisor = Column(String(200), nullable=True, index=True)   # Jefe de Frente
    codigo_frente = Column(String(50), nullable=True)
    contacto_jefe = Column(String(100), nullable=True)
    categoria_red = Column(String(100), nullable=True, index=True)  # Redes Secundarias, etc.
    sector = Column(String(100), nullable=True)
    socio = Column(String(100), nullable=True)
    activo = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
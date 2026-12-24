from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from ..core.database import Base


class TopeSupervisor(Base):
    __tablename__ = "topes_supervisor"

    id = Column(Integer, primary_key=True, index=True)
    supervisor = Column(String(200), nullable=False, index=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True)
    cantidad_max = Column(Float, nullable=False, default=0)   # Tope diario
    activo = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relación con Item
    item = relationship("Item")
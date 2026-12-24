from fastapi import FastAPI
from .routers import cuadrillas
from .routers import cuadrillas, topes_supervisor   # ✅ agregar topes_supervisor
from fastapi.middleware.cors import CORSMiddleware
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from .core.database import engine, Base
# ✅ Importamos reportes
from .routers import (
    almacenes, items, configuracion, usuarios, notificaciones,
    movimientos, audit_log, jarvis, reportes, cuadrillas, topes_supervisor
)

app = FastAPI(
    title="Sistema de Gestión de Almacenes",
    description="API para gestionar múltiples almacenes e inventario",
    version="1.0.0"
)

# ✅ CRÍTICO: Confiar en los headers del proxy de Railway
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "https://almacenes-app-five.vercel.app",
        "https://almacenes-app-larrys-projects-c1f6434d.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=3600,
)

# Routers
app.include_router(almacenes.router)
app.include_router(items.router)
app.include_router(configuracion.router)
app.include_router(usuarios.router)
app.include_router(notificaciones.router)
app.include_router(movimientos.router)
app.include_router(audit_log.router)
app.include_router(jarvis.router, prefix="/api/jarvis", tags=["jarvis"])
# ✅ NUEVO: Reportes (Kardex diario + Categoría DIARIO)
app.include_router(reportes.router)
app.include_router(cuadrillas.router)
app.include_router(topes_supervisor.router)
@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)

@app.get("/")
def root():
    return {
        "message": "API de Gestión de Almacenes",
        "version": "1.0.0",
        "endpoints": {
            "almacenes": "/almacenes/",
            "items": "/items/",
            "notificaciones": "/notificaciones/",
            "movimientos": "/movimientos/",
            "audit_log": "/audit-log/",
            "jarvis_ia": "/api/jarvis/parse-command",
            "reportes_kardex": "/reportes/kardex-diario",
            "reportes_categoria_diario": "/reportes/categoria-diario",
            "cuadrillas": "/cuadrillas/",
            "topes_supervisor": "/topes-supervisor/",
        }
    }

@app.get("/health")
def health_check():
    return {"status": "healthy"}
# 🏗️ Almacenes-App CSM

Sistema web de gestión de almacenes para el proyecto **CSM (Cables y Redes)** — control de inventario, movimientos, cuadrillas de campo y reportes operativos diarios con alertas inteligentes.

> **Tesis:** Sistema de control de inventario y trazabilidad de materiales por supervisor para obras de redes eléctricas.
> **Autor:** Larry Frank
> **Stack:** FastAPI · Next.js · PostgreSQL (Supabase) · Railway · Vercel

---

## 📑 Tabla de contenidos

1. [Arquitectura general](#-arquitectura-general)
2. [Stack tecnológico](#-stack-tecnológico)
3. [Modelo de datos](#-modelo-de-datos)
4. [Módulos implementados (los 6 pasos)](#-módulos-implementados)
5. [Flujos clave](#-flujos-clave)
6. [Migraciones SQL](#-migraciones-sql)
7. [Variables de entorno y despliegue](#-variables-de-entorno-y-despliegue)
8. [Estructura del repositorio](#-estructura-del-repositorio)
9. [Capturas sugeridas para la tesis](#-capturas-sugeridas-para-la-tesis)
10. [Roadmap futuro](#-roadmap-futuro)

---

## 🧭 Arquitectura general

```
┌─────────────────────────┐        ┌──────────────────────────┐
│  Frontend (Vercel)      │        │  Backend (Railway)       │
│  Next.js + React        │◄──────►│  FastAPI + SQLAlchemy    │
│  Tailwind + Chart.js    │  HTTPS │  Auth por email (header) │
│  react-hot-toast        │        │  Auditoría integrada     │
│  xlsx (export)          │        │  openpyxl (import)       │
└─────────────────────────┘        └────────────┬─────────────┘
                                                │
                                                │ SQL
                                                ▼
                                   ┌──────────────────────────┐
                                   │  Supabase (PostgreSQL)   │
                                   │  Auth + Storage + DB     │
                                   └──────────────────────────┘
```

**Flujo de datos:**
- El frontend consume el backend con `axios` (interceptor que inyecta `X-User-Email` desde la sesión de Supabase).
- El backend valida, aplica lógica de negocio, ajusta stock y registra auditoría.
- Todo vive en PostgreSQL gestionado por Supabase.
- Deploy automático: `git push origin main` → Railway (backend) + Vercel (frontend).

---

## 🛠 Stack tecnológico

| Capa | Tecnología | Uso |
|---|---|---|
| **Backend** | FastAPI | API REST asíncrona |
| | SQLAlchemy | ORM + relaciones |
| | Pydantic v2 | Validación de schemas |
| | openpyxl | Importación masiva de Excel |
| | JARVIS (voz) | Whisper + TTS Pablo, modo pasivo |
| **Frontend** | Next.js (App/Pages Router) | Framework React |
| | TailwindCSS | Estilos utility-first |
| | Chart.js + react-chartjs-2 | Gráficos de stock y categorías |
| | xlsx (SheetJS) | Exportación a Excel |
| | react-hot-toast | Notificaciones |
| | react-icons (Fi*) | Iconografía |
| **Infra** | Railway | Backend + auto-deploy |
| | Vercel | Frontend + CDN |
| | Supabase | PostgreSQL + Auth + Storage |
| **Control** | Git + GitHub | `main` como rama de producción |

---

## 🗄 Modelo de datos

### Tablas principales

#### `almacenes`
Almacenes físicos (Almacén 1, 8, 10, etc.).

#### `items`
Catálogo maestro de productos.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | int PK | |
| `nombre` | varchar | Descripción larga |
| `codigo` | varchar unique | Código del producto |
| `categoria` | varchar | Ej. `DIARIO`, `PVC`, etc. |
| `descripcion` | varchar | |
| `stock` | float | Stock actual |
| `stock_minimo` | float | Umbral de alerta |
| `precio`, `precio_costo` | float | |
| `unidad_medida` | varchar | und, m, kg, … |
| `ubicacion` | varchar | |
| `almacen_id` | FK → almacenes | |
| `activo` | bool | Soft delete |
| `created_at`, `updated_at` | timestamptz | |

#### `movimientos`
Cabecera de movimientos (entrada / salida).

| Campo | Tipo | Notas |
|---|---|---|
| `id` | bigint PK | |
| `tipo` | varchar | `entrada` / `salida` |
| `fecha` | date | Fecha local |
| `numero_documento` | varchar | Guía / Vale / Factura |
| `proveedor` | varchar | Solo entradas |
| `destino` | varchar | **Capataz** (solo salidas) |
| `supervisor` | varchar | **Jefe de Frente** (NUEVO) |
| `observacion` | text | Notas libres |
| `usuario_email` | varchar | Quién registró |
| `created_at` | timestamptz | |

#### `movimiento_detalles`
Líneas del movimiento (N productos por movimiento).

| Campo | Tipo | Notas |
|---|---|---|
| `id` | bigint PK | |
| `movimiento_id` | FK → movimientos | ondelete CASCADE |
| `item_id` | FK → items | |
| `cantidad` | float | |
| `stock_anterior`, `stock_nuevo` | float | Trazabilidad |

#### `cuadrillas` (NUEVO)
Catálogo maestro de cuadrillas de campo, importado desde Excel.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | int PK | |
| `capataz` | varchar | Nombre del capataz |
| `contacto` | varchar | Celular |
| `supervisor` | varchar | Jefe de Frente |
| `codigo_frente` | varchar | |
| `contacto_jefe` | varchar | |
| `categoria_red` | varchar | Redes Secundarias / Primarias / Obras Civiles / Electromecánica |
| `sector` | varchar | |
| `socio` | varchar | |
| `activo` | bool | Soft delete |

#### `topes_supervisor` (NUEVO)
Límite diario de salida por supervisor + producto.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | int PK | |
| `supervisor` | varchar | |
| `item_id` | FK → items | |
| `cantidad_max` | float | Tope diario |
| `activo` | bool | |

> Restricción única: `(LOWER(supervisor), item_id)` donde `activo = TRUE`.

#### `audit_log`
Registro de auditoría (crear / editar / eliminar / importar) en `items`, `movimientos`, `cuadrillas`, `topes_supervisor`.

---

## 🧩 Módulos implementados

### ✅ Paso 1 — Búsqueda multi-término en Productos

**Problema:** los usuarios buscan como en Excel: `TUB* PVC* 2"`.

**Solución:**
- Nuevo helper `parse_search_terms(search)` que:
  - Elimina `*` (reemplaza por espacio)
  - Divide por espacios
  - Filtra vacíos y duplicados (case-insensitive)
  - Limita a 10 términos máximo
- Nuevo helper `apply_multi_term_search(query, search)` que construye:
  ```sql
  (nombre ILIKE %TUB% OR codigo ILIKE %TUB%)
  AND (nombre ILIKE %PVC% OR codigo ILIKE %PVC%)
  AND (nombre ILIKE %2"% OR codigo ILIKE %2"%)
  ```
- El endpoint `GET /items/?search=...` mantiene compatibilidad total con el frontend.

**Archivo:** `backend/app/routers/items.py`

---

### ✅ Paso 2 — Campo `supervisor` en Movimientos

**Problema:** las salidas solo registraban `destino` (texto libre). Se necesitaba distinguir **Capataz** (quien recibe) de **Supervisor** (Jefe de Frente que supervisa).

**Solución:**
- Nuevo campo `supervisor` en tabla `movimientos` (`VARCHAR(200)`).
- `destino` se mantiene y se documenta como **Capataz**.
- `observacion` se mantiene para notas libres.
- Backend: `create`, `update` y `list` aceptan y filtran por `supervisor`.
- Frontend: campo en el formulario de creación y edición, visible en modal de detalle, historial y export Excel.

**Archivos:**
- `backend/app/models/movimiento.py`
- `backend/app/schemas/movimiento.py`
- `backend/app/routers/movimientos.py`
- `frontend/src/pages/movimientos.jsx`

---

### ✅ Paso 3 — Catálogo de Cuadrillas

**Problema:** no existía un maestro de capataces, supervisores, frentes y categorías de red. El Excel `MASTER DE CUADRILLAS 19-Dic-2026.xlsx` tiene 49 cuadrillas en 4 categorías (Redes Secundarias, Redes Primarias, Obras Civiles, Electromecánica).

**Solución:**
- Nueva tabla `cuadrillas` con 8 campos (ver modelo).
- Endpoints:
  - `GET /cuadrillas/` — listado con filtros (`search`, `supervisor`, `categoria_red`)
  - `GET /cuadrillas/autocomplete?campo=capataz|supervisor&q=...` — sugerencias únicas para Paso 4
  - `GET /cuadrillas/stats/summary` — totales por categoría y top supervisores
  - `POST /cuadrillas/import-excel` — **upsert** por `(capataz, codigo_frente)` con match flexible de columnas
  - CRUD completo (crear / editar / soft delete)
- Página `frontend/src/pages/cuadrillas.jsx` con stats, filtros, tabla, modal CRUD, importar/exportar Excel y paginación.

**Archivos:**
- `backend/app/models/cuadrilla.py`
- `backend/app/schemas/cuadrilla.py`
- `backend/app/routers/cuadrillas.py`
- `frontend/src/pages/cuadrillas.jsx`
- `frontend/src/services/api.js` (nuevo `cuadrillaService`)

---

### ✅ Paso 4 — Autocomplete de Capataz y Supervisor

**Problema:** los campos `destino` y `supervisor` eran texto libre → errores de tipeo, nombres inconsistentes en reportes.

**Solución:**
- Componente reutilizable `AutocompleteInput` (en `movimientos.jsx`) con:
  - Debounce 250 ms
  - Navegación con teclado (`↑ ↓ Enter Esc`)
  - Cierre al hacer clic fuera
  - Spinner de carga
  - Metadata visible (supervisor, categoría, código frente)
- Consume `/cuadrillas/autocomplete?campo=capataz|supervisor`.
- **Fallback inteligente**: si la tabla `cuadrillas` está vacía o falla la red, mezcla con los nombres ya usados en el historial de movimientos (nunca se queda vacío).
- **Auto-relleno**: al seleccionar un capataz, si el campo `supervisor` está vacío, lo completa automáticamente con el jefe de frente asignado en la cuadrilla + toast.

**Archivo:** `frontend/src/pages/movimientos.jsx`

---

### ✅ Paso 5 — Reporte Diario por Supervisor + TOPE + Alerta

**Problema:** los ingenieros (Angelo Paredes García, Melisa Melgarejo Huamán, Roald Calderón Gormas) necesitaban control diario de cuánto material sale a campo, con un límite máximo por producto y alertas cuando se exceda.

**Solución:**
- Nueva tabla `topes_supervisor` (`supervisor + item_id + cantidad_max`).
- Endpoint `GET /reportes/diario-supervisor?fecha=YYYY-MM-DD`:
  - Agrupa salidas del día por `(supervisor, item_id)`.
  - Compara contra el tope configurado.
  - Clasifica estado:
    - `OK` → < 80% del tope
    - `CERCA` → 80–100% del tope 🟡
    - `EXCEDIDO` → > 100% del tope 🔴
    - `SIN_TOPE` → no hay tope configurado ⚪
- Endpoints CRUD `/topes-supervisor/` + `getSupervisores()`.
- Frontend en `reportes.jsx`:
  - Cards de resumen: supervisores activos, total alertas, excedidos, fecha.
  - Banner rojo si hay productos excedidos.
  - Tabla por supervisor con barra de progreso y estado.
  - Modal **Configurar Topes** para crear/editar/eliminar.
  - Exportación a Excel del reporte diario.

**Archivos:**
- `backend/app/models/tope_supervisor.py`
- `backend/app/schemas/tope_supervisor.py`
- `backend/app/routers/topes_supervisor.py`
- `backend/app/routers/reportes.py` (endpoint `diario-supervisor`)
- `frontend/src/services/api.js` (`topeService`, `reporteService`)
- `frontend/src/pages/reportes.jsx`

---

### ✅ Paso 6 — Vista previa en MODAL GRANDE (Kardex y Categoría DIARIO)

**Problema:** las tablas inline truncaban la descripción del producto a 260 px y no permitían leer nombres completos.

**Solución:**
- Kardex del Día y Categoría DIARIO ahora se abren en **modales `max-w-7xl`** (casi pantalla completa).
- Descripción completa del producto visible (`whitespace-normal break-words min-w-[300px]`).
- Cabecera de tabla **sticky** al hacer scroll.
- Cards de resumen arriba: total productos, ingresos, egresos, neto / stock actual.
- Botones **Excel** e **Imprimir** dentro de cada modal.
- Cierre con `X`, botón "Cerrar", clic fuera del modal y tecla `Esc`.
- Función `imprimirKardex()` / `imprimirDiario()` que abre ventana nueva con estilos limpios para imprimir.

**Archivo:** `frontend/src/pages/reportes.jsx`

---

## 🔄 Flujos clave

### 1. Registrar una salida con capataz + supervisor
```
Frontend (movimientos.jsx)
  └─ Usuario escribe "C" en Destino (Capataz)
       └─ AutocompleteInput → GET /cuadrillas/autocomplete?campo=capataz&q=C
            └─ Backend devuelve capataces únicos
       └─ Usuario selecciona "CHRISTIAN ESPINOZA"
            └─ Auto-relleno: supervisor = "Angelo Paredes García" (si estaba vacío)
  └─ Usuario agrega productos y envía
       └─ POST /movimientos/
            └─ Backend valida stock, resta, guarda detalles con stock_anterior/stock_nuevo
            └─ Registra auditoría
```

### 2. Consultar Reporte Diario por Supervisor
```
Frontend (reportes.jsx)
  └─ Usuario elige fecha → "Ver"
       └─ GET /reportes/diario-supervisor?fecha=2026-12-24
            └─ Backend:
                 1) SELECT supervisor, item_id, SUM(cantidad)
                    FROM movimientos JOIN movimiento_detalles
                    WHERE tipo='salida' AND fecha=?
                    GROUP BY supervisor, item_id
                 2) Carga topes de topes_supervisor
                 3) Calcula % y estado (OK / CERCA / EXCEDIDO / SIN_TOPE)
                 4) Devuelve agrupado por supervisor con resumen
       └─ Frontend pinta cards + tabla + barra de progreso + banner de alerta
```

### 3. Importar Excel de cuadrillas
```
Frontend (cuadrillas.jsx)
  └─ Usuario selecciona MASTER DE CUADRILLAS 19-Dic-2026.xlsx
       └─ POST /cuadrillas/import-excel (multipart)
            └─ Backend:
                 1) Busca hoja con "cuadrilla" en el nombre
                 2) Detecta fila de encabezados (contiene "Capataz")
                 3) Match flexible de columnas (case-insensitive, substring)
                 4) UPSERT por (capataz, codigo_frente)
                 5) Devuelve {creados, actualizados, omitidos, errores}
       └─ Frontend muestra toast con resumen
```

---

## 🗃 Migraciones SQL

Ejecutar en el **SQL Editor de Supabase** (idempotentes, seguras de repetir):

```sql
-- ============================================
-- PASO 2: Campo supervisor en movimientos
-- ============================================
ALTER TABLE movimientos
ADD COLUMN IF NOT EXISTS supervisor VARCHAR(200);

-- ============================================
-- PASO 3: Catálogo de cuadrillas
-- ============================================
CREATE TABLE IF NOT EXISTS cuadrillas (
    id SERIAL PRIMARY KEY,
    capataz VARCHAR(200) NOT NULL,
    contacto VARCHAR(100),
    supervisor VARCHAR(200),
    codigo_frente VARCHAR(50),
    contacto_jefe VARCHAR(100),
    categoria_red VARCHAR(100),
    sector VARCHAR(100),
    socio VARCHAR(100),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_cuadrillas_capataz ON cuadrillas(capataz);
CREATE INDEX IF NOT EXISTS ix_cuadrillas_supervisor ON cuadrillas(supervisor);
CREATE INDEX IF NOT EXISTS ix_cuadrillas_categoria_red ON cuadrillas(categoria_red);

-- ============================================
-- PASO 5: Topes por supervisor
-- ============================================
CREATE TABLE IF NOT EXISTS topes_supervisor (
    id SERIAL PRIMARY KEY,
    supervisor VARCHAR(200) NOT NULL,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    cantidad_max DOUBLE PRECISION NOT NULL DEFAULT 0,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_topes_supervisor_supervisor ON topes_supervisor(supervisor);
CREATE INDEX IF NOT EXISTS ix_topes_supervisor_item_id ON topes_supervisor(item_id);

CREATE UNIQUE INDEX IF NOT EXISTS ux_topes_supervisor_supervisor_item
ON topes_supervisor (LOWER(supervisor), item_id)
WHERE activo = TRUE;
```

---

## ⚙️ Variables de entorno y despliegue

### Backend (Railway)

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Cadena de conexión PostgreSQL de Supabase |
| `SUPABASE_URL` | URL del proyecto Supabase |
| `SUPABASE_KEY` | Service role key (para auth/storage) |
| `OPENAI_API_KEY` | Para JARVIS (Whisper + TTS) |

### Frontend (Vercel)

| Variable | Descripción |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://almacenes-app-production.up.railway.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | URL de Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key de Supabase |

### Flujo de deploy

```bash
# 1) Cambios locales
git add .
git commit -m "feat(...): descripción"

# 2) Push a main → deploy automático
git push origin main
```

- **Railway** detecta el push y redeploya el backend (FastAPI).
- **Vercel** detecta el push y redeploya el frontend (Next.js).
- ⚠️ **Antes de pushear**: ejecutar las migraciones SQL nuevas en Supabase.

---

## 📂 Estructura del repositorio

```
almacenes-app/
├── backend/
│   └── app/
│       ├── core/
│       │   └── database.py
│       ├── models/
│       │   ├── _init_.py          ⚠️ renombrar a __init__.py
│       │   ├── almacen.py
│       │   ├── item.py
│       │   ├── movimiento.py
│       │   ├── cuadrilla.py       ✅ Paso 3
│       │   └── tope_supervisor.py ✅ Paso 5
│       ├── schemas/
│       │   ├── item.py
│       │   ├── movimiento.py
│       │   ├── cuadrilla.py       ✅ Paso 3
│       │   └── tope_supervisor.py ✅ Paso 5
│       ├── routers/
│       │   ├── items.py           ✅ Paso 1
│       │   ├── movimientos.py     ✅ Paso 2
│       │   ├── cuadrillas.py      ✅ Paso 3
│       │   ├── topes_supervisor.py✅ Paso 5
│       │   └── reportes.py        ✅ Paso 5
│       ├── utils/
│       │   └── audit_helper.py
│       └── main.py
│
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── movimientos.jsx    ✅ Pasos 2 y 4
│       │   ├── cuadrillas.jsx     ✅ Paso 3
│       │   └── reportes.jsx       ✅ Pasos 5 y 6
│       ├── services/
│       │   └── api.js             ✅ Pasos 3 y 5
│       ├── hooks/
│       │   └── useAuth.js
│       └── components/
│
└── README.md
```

---

## 📸 Capturas sugeridas para la tesis

Para el documento y las diapositivas de sustentación, se recomienda incluir:

1. **Login / Dashboard** — vista general del sistema.
2. **Productos — búsqueda multi-término** — captura buscando `TUB* PVC* 2"` con resultados.
3. **Movimientos — registrar salida** — formulario con autocomplete de capataz y supervisor visible (dropdown abierto).
4. **Movimientos — auto-relleno de supervisor** — toast "Supervisor autocompletado: Angelo Paredes García".
5. **Cuadrillas — listado e importación** — tabla con stats arriba y toast de importación exitosa.
6. **Reporte Diario por Supervisor** — con un producto en 🟡 CERCA y otro en 🔴 EXCEDIDO.
7. **Modal Configurar Topes** — formulario + tabla de topes configurados.
8. **Kardex del Día — modal grande** — con descripción completa visible de un producto de nombre largo.
9. **Categoría DIARIO — modal grande** — con cards de resumen (stock inicial, ingresos, egresos, actual).
10. **Excel exportado** — captura de la hoja generada con las columnas nuevas (`Supervisor (Jefe de Frente)`).

> 💡 **Tip:** para las capturas de modales, usa una ventana de navegador a 1440×900 o similar para que se vea el `max-w-7xl` completo.

---

## 🚀 Roadmap futuro

Ideas para siguientes iteraciones (post-tesis):

- [ ] **Alertas push / WhatsApp** cuando un supervisor exceda el tope (integración con Twilio o WhatsApp Cloud API).
- [ ] **Dashboard gerencial** con KPIs: consumo por supervisor, evolución semanal, top productos.
- [ ] **Firma digital** del capataz al recibir el material (canvas + storage en Supabase).
- [ ] **Modo offline** para campo (PWA + sincronización diferida).
- [ ] **Roles granulares** (admin, supervisor, capataz, auditor) con RLS en Supabase.
- [ ] **Historial de cambios por producto** (ya existe auditoría; falta vista UI).
- [ ] **Importación de movimientos** desde Excel (masiva).
- [ ] **Notificaciones por email** (Resend / SendGrid) al cierre del día 20:00 con resumen de alertas.

---

## 👨‍💻 Autor

**Larry Frank**
- GitHub: [@LarryFrank0114](https://github.com/LarryFrank0114)
- Repo: [almacenes-app](https://github.com/LarryFrank0114/almacenes-app)

---

## 📄 Licencia

Proyecto académico — tesis de grado. Todos los derechos reservados al autor.
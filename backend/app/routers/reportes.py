# backend/app/routers/reportes.py
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from ..models.movimiento import Movimiento, MovimientoDetalle
from ..models.tope_supervisor import TopeSupervisor
from ..models.item import Item
from datetime import date, datetime, timedelta
from io import BytesIO
from typing import Optional

from ..core.database import get_db
from ..models.item import Item
from ..models.movimiento import Movimiento, MovimientoDetalle
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

router = APIRouter(prefix="/reportes", tags=["Reportes"])


# ========================================================
# 🎨 HELPERS DE ESTILO EXCEL (encabezado corporativo)
# ========================================================
def _aplicar_estilo_encabezado(ws, titulo_empresa="CONSORCIO SAN MIGUEL",
                                 titulo_reporte="REPORTE DE ALMACÉN",
                                 fecha_reporte=None):
    """Aplica un encabezado tipo informe corporativo en las primeras 3 filas."""
    # Fila 1: Empresa
    ws.merge_cells('A1:G1')
    c1 = ws['A1']
    c1.value = titulo_empresa
    c1.font = Font(name='Calibri', size=14, bold=True, color='FFFFFF')
    c1.fill = PatternFill('solid', fgColor='1F4E78')
    c1.alignment = Alignment(horizontal='center', vertical='center')
    ws.row_dimensions[1].height = 26

    # Fila 2: Reporte
    ws.merge_cells('A2:G2')
    c2 = ws['A2']
    c2.value = titulo_reporte
    c2.font = Font(name='Calibri', size=12, bold=True, color='1F4E78')
    c2.fill = PatternFill('solid', fgColor='D9E1F2')
    c2.alignment = Alignment(horizontal='center', vertical='center')
    ws.row_dimensions[2].height = 22

    # Fila 3: Fecha
    ws.merge_cells('A3:G3')
    c3 = ws['A3']
    c3.value = f"Fecha de generación: {fecha_reporte or date.today().strftime('%d/%m/%Y')}"
    c3.font = Font(name='Calibri', size=10, italic=True)
    c3.alignment = Alignment(horizontal='right')
    ws.row_dimensions[3].height = 18


def _aplicar_estilo_header_tabla(ws, row_header):
    """Aplica estilo a la fila de encabezados de tabla (amarillo como tu muestra)."""
    fill = PatternFill('solid', fgColor='FFFF00')
    font = Font(name='Calibri', size=11, bold=True)
    border = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin')
    )
    for cell in ws[row_header]:
        if cell.value is not None:
            cell.fill = fill
            cell.font = font
            cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
            cell.border = border
    ws.row_dimensions[row_header].height = 32


def _autoajustar_columnas(ws, min_width=10, max_width=45):
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        max_len = 0
        for cell in col:
            if cell.value:
                max_len = max(max_len, len(str(cell.value)))
        ws.column_dimensions[letter].width = max(min_width, min(max_len + 2, max_width))


# ========================================================
# 📅 KARDEX DIARIO
# ========================================================
@router.get("/kardex-diario")
def get_kardex_diario(
    fecha: Optional[str] = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db)
):
    """Devuelve los movimientos del día agrupados por producto."""
    if fecha:
        try:
            dia = datetime.strptime(fecha, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(400, "Formato de fecha inválido. Use YYYY-MM-DD")
    else:
        dia = date.today()

    movs = db.query(Movimiento).filter(Movimiento.fecha == dia).all()
    mov_ids = [m.id for m in movs]

    detalles = []
    if mov_ids:
        detalles = db.query(MovimientoDetalle).filter(
            MovimientoDetalle.movimiento_id.in_(mov_ids)
        ).all()

    # Agrupar por item
    por_item = {}
    for det in detalles:
        mov = next((m for m in movs if m.id == det.movimiento_id), None)
        if not mov:
            continue
        item = db.query(Item).filter(Item.id == det.item_id).first()
        if not item:
            continue
        key = item.id
        if key not in por_item:
            por_item[key] = {
                "item_id": item.id,
                "codigo": item.codigo,
                "nombre": item.nombre,
                "unidad": item.unidad_medida or 'und',
                "ingresos": 0.0,
                "egresos": 0.0,
                "stock_anterior": det.stock_anterior,
                "stock_actual": item.stock,
            }
        if mov.tipo == 'entrada':
            por_item[key]["ingresos"] += float(det.cantidad)
        else:
            por_item[key]["egresos"] += float(det.cantidad)

    return {
        "fecha": dia.isoformat(),
        "total_movimientos": len(movs),
        "items": list(por_item.values()),
    }


@router.get("/kardex-diario/export")
def export_kardex_diario(
    fecha: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Genera Excel del Kardex diario con encabezado corporativo."""
    data = get_kardex_diario(fecha=fecha, db=db)
    wb = Workbook()
    ws = wb.active
    ws.title = "Kardex Diario"

    _aplicar_estilo_encabezado(
        ws,
        titulo_empresa="CONSORCIO SAN MIGUEL",
        titulo_reporte=f"KARDEX DIARIO - {data['fecha']}",
        fecha_reporte=data['fecha']
    )

    headers = ["#", "Código", "Material", "Unidad", "Stock Anterior",
               "Ingresos", "Egresos", "Stock Actual"]
    for idx, h in enumerate(headers, start=1):
        ws.cell(row=5, column=idx, value=h)
    _aplicar_estilo_header_tabla(ws, 5)

    border = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin')
    )

    for i, it in enumerate(data["items"], start=1):
        r = 5 + i
        ws.cell(row=r, column=1, value=i)
        ws.cell(row=r, column=2, value=it["codigo"])
        ws.cell(row=r, column=3, value=it["nombre"])
        ws.cell(row=r, column=4, value=it["unidad"])
        ws.cell(row=r, column=5, value=it["stock_anterior"])
        ws.cell(row=r, column=6, value=it["ingresos"])
        ws.cell(row=r, column=7, value=it["egresos"])
        ws.cell(row=r, column=8, value=it["stock_actual"])
        for col in range(1, 9):
            ws.cell(row=r, column=col).border = border

    _autoajustar_columnas(ws)

    output = BytesIO()
    wb.save(output)
    output.seek(0)

    filename = f"kardex_diario_{data['fecha']}.xlsx"
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


# ========================================================
# 📊 REPORTE CATEGORÍA "DIARIO"
# ========================================================
@router.get("/categoria-diario")
def get_categoria_diario(
    fecha_desde: Optional[str] = Query(None, description="YYYY-MM-DD"),
    fecha_hasta: Optional[str] = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db)
):
    """
    Reporte de la categoría DIARIO:
    item | stock_inicial | ingresos | egresos | stock_actual
    """
    if fecha_desde:
        desde = datetime.strptime(fecha_desde, "%Y-%m-%d").date()
    else:
        desde = date.today().replace(day=1)  # inicio del mes
    if fecha_hasta:
        hasta = datetime.strptime(fecha_hasta, "%Y-%m-%d").date()
    else:
        hasta = date.today()

    # Items de la categoría DIARIO
    items = db.query(Item).filter(
        func.upper(Item.categoria) == 'DIARIO'
    ).order_by(Item.nombre).all()

    resultado = []
    for item in items:
        detalles = db.query(MovimientoDetalle).join(Movimiento).filter(
            MovimientoDetalle.item_id == item.id,
            Movimiento.fecha >= desde,
            Movimiento.fecha <= hasta,
        ).all()

        ingresos = sum(float(d.cantidad) for d in detalles if d.movimiento.tipo == 'entrada')
        egresos = sum(float(d.cantidad) for d in detalles if d.movimiento.tipo == 'salida')

        # stock inicial = stock actual - ingresos + egresos
        stock_actual = float(item.stock or 0)
        stock_inicial = stock_actual - ingresos + egresos

        resultado.append({
            "item_id": item.id,
            "codigo": item.codigo,
            "nombre": item.nombre,
            "unidad": item.unidad_medida or 'und',
            "stock_inicial": round(stock_inicial, 2),
            "ingresos": round(ingresos, 2),
            "egresos": round(egresos, 2),
            "stock_actual": round(stock_actual, 2),
        })

    return {
        "fecha_desde": desde.isoformat(),
        "fecha_hasta": hasta.isoformat(),
        "total_items": len(resultado),
        "items": resultado,
    }


@router.get("/categoria-diario/export")
def export_categoria_diario(
    fecha_desde: Optional[str] = None,
    fecha_hasta: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Excel de la categoría DIARIO con formato corporativo."""
    data = get_categoria_diario(fecha_desde=fecha_desde, fecha_hasta=fecha_hasta, db=db)

    wb = Workbook()
    ws = wb.active
    ws.title = "Categoría DIARIO"

    _aplicar_estilo_encabezado(
        ws,
        titulo_empresa="CONSORCIO SAN MIGUEL",
        titulo_reporte=f"REPORTE CATEGORÍA DIARIO ({data['fecha_desde']} al {data['fecha_hasta']})",
        fecha_reporte=date.today().strftime('%d/%m/%Y')
    )

    headers = ["Item", "Material", "Unidad", "Stock Inicial",
               "Ingresos", "Egresos", "Stock Actual"]
    for idx, h in enumerate(headers, start=1):
        ws.cell(row=5, column=idx, value=h)
    _aplicar_estilo_header_tabla(ws, 5)

    border = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin')
    )

    for i, it in enumerate(data["items"], start=1):
        r = 5 + i
        ws.cell(row=r, column=1, value=it["codigo"])
        ws.cell(row=r, column=2, value=it["nombre"])
        ws.cell(row=r, column=3, value=it["unidad"])
        ws.cell(row=r, column=4, value=it["stock_inicial"])
        ws.cell(row=r, column=5, value=it["ingresos"])
        ws.cell(row=r, column=6, value=it["egresos"])
        ws.cell(row=r, column=7, value=it["stock_actual"])
        for col in range(1, 8):
            ws.cell(row=r, column=col).border = border

    _autoajustar_columnas(ws)

    output = BytesIO()
    wb.save(output)
    output.seek(0)

    filename = f"categoria_diario_{data['fecha_desde']}_{data['fecha_hasta']}.xlsx"
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

# ============================================
# ✅ NUEVO: REPORTE DIARIO POR SUPERVISOR (CON TOPE + ALERTA)
# ============================================
@router.get("/diario-supervisor")
def reporte_diario_supervisor(
    fecha: Optional[date] = None,
    db: Session = Depends(get_db),
):
    """
    Reporte diario de salidas agrupadas por supervisor + producto.
    
    - Suma las salidas del día por (supervisor, item_id)
    - Compara contra el tope configurado en `topes_supervisor`
    - Estado:
        * OK         → < 80% del tope
        * CERCA      → 80% a 100% del tope
        * EXCEDIDO   → > 100% del tope
        * SIN_TOPE   → no hay tope configurado
    """
    fecha = fecha or date.today()

    # 1) Traer salidas del día con supervisor
    rows = (
        db.query(
            Movimiento.supervisor,
            MovimientoDetalle.item_id,
            func.sum(MovimientoDetalle.cantidad).label("total"),
        )
        .join(MovimientoDetalle, MovimientoDetalle.movimiento_id == Movimiento.id)
        .filter(
            Movimiento.tipo == "salida",
            Movimiento.fecha == fecha,
            Movimiento.supervisor.isnot(None),
            Movimiento.supervisor != "",
        )
        .group_by(Movimiento.supervisor, MovimientoDetalle.item_id)
        .all()
    )

    if not rows:
        return {
            "fecha": fecha.isoformat(),
            "supervisores": [],
            "total_alertas": 0,
            "alertas_criticas": 0,
        }

    # 2) Cargar info de items
    item_ids = list({r.item_id for r in rows})
    items_map = {
        i.id: i
        for i in db.query(Item).filter(Item.id.in_(item_ids)).all()
    }

    # 3) Cargar topes por (supervisor_lower, item_id)
    supervisores_unicos = list({r.supervisor for r in rows})
    topes_rows = (
        db.query(TopeSupervisor)
        .filter(
            TopeSupervisor.activo == True,
            func.lower(TopeSupervisor.supervisor).in_([s.lower() for s in supervisores_unicos]),
        )
        .all()
    )
    topes_map = {(t.supervisor.lower(), t.item_id): t.cantidad_max for t in topes_rows}

    # 4) Agrupar por supervisor
    por_supervisor = {}
    for r in rows:
        sup = r.supervisor
        if sup not in por_supervisor:
            por_supervisor[sup] = []
        item = items_map.get(r.item_id)
        salida = float(r.total or 0)
        tope = topes_map.get((sup.lower(), r.item_id))

        if tope is None:
            estado = "SIN_TOPE"
            pct = None
        else:
            pct = round((salida / tope) * 100, 1) if tope > 0 else 0
            if pct > 100:
                estado = "EXCEDIDO"
            elif pct >= 80:
                estado = "CERCA"
            else:
                estado = "OK"

        por_supervisor[sup].append({
            "item_id": r.item_id,
            "item_nombre": item.nombre if item else f"Item #{r.item_id}",
            "item_codigo": item.codigo if item else "—",
            "unidad_medida": item.unidad_medida if item else None,
            "salida_hoy": salida,
            "tope": tope,
            "porcentaje": pct,
            "estado": estado,
        })

    # 5) Armar respuesta
    supervisores_resp = []
    total_alertas = 0
    alertas_criticas = 0

    for sup, items_list in sorted(por_supervisor.items(), key=lambda x: x[0].lower()):
        # Ordenar: EXCEDIDO → CERCA → SIN_TOPE → OK, luego por porcentaje desc
        orden = {"EXCEDIDO": 0, "CERCA": 1, "SIN_TOPE": 2, "OK": 3}
        items_list.sort(key=lambda it: (orden.get(it["estado"], 9), -(it["porcentaje"] or 0)))

        cerca = sum(1 for it in items_list if it["estado"] == "CERCA")
        excedido = sum(1 for it in items_list if it["estado"] == "EXCEDIDO")
        sin_tope = sum(1 for it in items_list if it["estado"] == "SIN_TOPE")

        total_alertas += cerca + excedido
        alertas_criticas += excedido

        supervisores_resp.append({
            "supervisor": sup,
            "total_items": len(items_list),
            "total_salidas": sum(it["salida_hoy"] for it in items_list),
            "alertas_cerca": cerca,
            "alertas_excedido": excedido,
            "sin_tope": sin_tope,
            "items": items_list,
        })

    return {
        "fecha": fecha.isoformat(),
        "supervisores": supervisores_resp,
        "total_alertas": total_alertas,
        "alertas_criticas": alertas_criticas,
    }
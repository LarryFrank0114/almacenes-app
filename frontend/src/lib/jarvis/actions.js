// frontend/src/lib/jarvis/actions.js
// Handlers que consultan la API y devuelven { text, route? }

import { itemService, movimientoService, warehouseService } from '../../services/api';
import { responses } from './responses';
import { getDateRange, labelRango } from './helpers';

const hoy = () => new Date().toISOString().split('T')[0];

// ✅ 1) Stock de un producto específico
export async function actionStockProducto({ producto }) {
  try {
    const res = await itemService.getAll({ search: producto, limit: 20 });
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);

    if (data.length === 0) {
      return { text: responses.stockProductoNoEncontrado({ producto }) };
    }

    if (data.length === 1) {
      const item = data[0];
      return {
        text: responses.stockProducto({
          producto: item.nombre,
          cantidad: item.stock,
          unidad: item.unidad_medida,
        }),
        route: `/productos?search=${encodeURIComponent(item.nombre)}`,
      };
    }

    return {
      text: responses.stockProductoMultiples({ producto, count: data.length }),
      route: `/productos?search=${encodeURIComponent(producto)}`,
    };
  } catch (e) {
    console.error('actionStockProducto', e);
    return { text: responses.error() };
  }
}

// ✅ 2) Total de productos
export async function actionTotalProductos() {
  try {
    const res = await itemService.getPaginated({ skip: 0, limit: 1 });
    const total = res.data?.total || 0;
    return { text: responses.totalProductos({ total }) };
  } catch (e) {
    console.error('actionTotalProductos', e);
    return { text: responses.error() };
  }
}

// ✅ 3) Movimientos por rango (hoy, ayer, semana, mes)
export async function actionMovimientosRango({ rango }) {
  try {
    const { desde, hasta } = getDateRange(rango);
    const res = await movimientoService.getAll({
      fecha_desde: desde,
      fecha_hasta: hasta,
      limit: 50,
    });
    const movimientos = res.data?.data || [];
    const total = res.data?.total || movimientos.length;
    return {
      text: responses.movimientosRango({
        total,
        ultimos: movimientos.slice(0, 3),
        rangoLabel: labelRango(rango),
      }),
      route: '/movimientos',
    };
  } catch (e) {
    console.error('actionMovimientosRango', e);
    return { text: responses.error() };
  }
}

// ✅ 4) Productos con stock bajo
export async function actionStockBajo() {
  try {
    const res = await itemService.getAll({ limit: 5000 });
    const all = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    const bajos = all.filter(i => Number(i.stock) <= Number(i.stock_minimo || 5));
    return {
      text: responses.stockBajo({ items: bajos }),
      route: '/productos',
    };
  } catch (e) {
    console.error('actionStockBajo', e);
    return { text: responses.error() };
  }
}

// ⭐ 5) Movimientos por categoría (con rango)
export async function actionMovimientosCategoria({ categoria, rango = 'hoy' }) {
  try {
    const { desde, hasta } = getDateRange(rango);
    const res = await movimientoService.getAll({
      fecha_desde: desde,
      fecha_hasta: hasta,
      limit: 200,
    });
    const movimientos = res.data?.data || [];

    const itemsRes = await itemService.getAll({ limit: 5000 });
    const allItems = Array.isArray(itemsRes.data) ? itemsRes.data : (itemsRes.data?.data || []);
    const categoriaNorm = categoria.toLowerCase();
    const itemIdsCategoria = new Set(
      allItems
        .filter(i => (i.categoria || '').toLowerCase().includes(categoriaNorm))
        .map(i => i.id)
    );

    const filtrados = movimientos.filter(m =>
      (m.detalles || []).some(d => itemIdsCategoria.has(d.item_id))
    );

    return {
      text: responses.movimientosCategoria({
        categoria,
        total: filtrados.length,
        movimientos: filtrados,
        rangoLabel: labelRango(rango),
      }),
      route: '/movimientos',
    };
  } catch (e) {
    console.error('actionMovimientosCategoria', e);
    return { text: responses.error() };
  }
}

// ⭐ 6) Stock por almacén
export async function actionStockPorAlmacen({ almacen }) {
  try {
    const almRes = await warehouseService.getAll();
    const almacenes = Array.isArray(almRes.data) ? almRes.data : (almRes.data?.data || []);
    const almNorm = almacen.toLowerCase();
    const matches = almacenes.filter(a => (a.nombre || '').toLowerCase().includes(almNorm));

    if (matches.length === 0) {
      return { text: responses.stockPorAlmacenNoEncontrado({ almacen }) };
    }
    if (matches.length > 1) {
      return { text: responses.stockPorAlmacenMultiples({ almacen, count: matches.length }) };
    }

    const target = matches[0];
    const itemsRes = await itemService.getAll({ almacen_id: target.id, limit: 5000 });
    const items = Array.isArray(itemsRes.data) ? itemsRes.data : (itemsRes.data?.data || []);
    const totalStock = items.reduce((acc, i) => acc + Number(i.stock || 0), 0);

    return {
      text: responses.stockPorAlmacen({
        almacen: target.nombre,
        totalProductos: items.length,
        totalStock,
      }),
      route: '/productos',
    };
  } catch (e) {
    console.error('actionStockPorAlmacen', e);
    return { text: responses.error() };
  }
}

// ⭐ 7) Top productos (por stock o precio)
export async function actionTopProductos({ cantidad = 5, criterio = 'stock' }) {
  try {
    const res = await itemService.getAll({ limit: 5000 });
    const all = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    const sorted = [...all].sort((a, b) => {
      const aVal = criterio === 'stock' ? Number(a.stock || 0) : Number(a.precio || 0);
      const bVal = criterio === 'stock' ? Number(b.stock || 0) : Number(b.precio || 0);
      return bVal - aVal;
    }).slice(0, cantidad);

    return {
      text: responses.topProductos({ criterio, items: sorted }),
      route: '/productos',
    };
  } catch (e) {
    console.error('actionTopProductos', e);
    return { text: responses.error() };
  }
}

// ✅ 8) Navegación simple
export function actionNav({ route, response }) {
  return { text: response, route };
}

// ✅ 9) Saludo
export function actionSaludo() {
  return { text: responses.saludo() };
}

// ============ EJECUTOR ============
export async function prepareMovSalida({ producto, cantidad, destino }) {
  try {
    const res = await itemService.getAll({ search: producto, limit: 20 });
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);

    if (data.length === 0) {
      return { type: 'error', text: responses.movProductoNoEncontrado({ producto }) };
    }
    if (data.length > 1) {
      return { type: 'error', text: responses.movProductoMultiples({ producto, count: data.length }) };
    }

    const item = data[0];
    if (Number(item.stock) < Number(cantidad)) {
      return {
        type: 'error',
        text: responses.movStockInsuficiente({
          producto: item.nombre,
          stockActual: item.stock,
          solicitado: cantidad,
        }),
      };
    }

    return {
      type: 'pending',
      text: responses.movSalidaConfirmar({
        producto: item.nombre,
        cantidad,
        unidad: item.unidad_medida,
        destino,
        stockActual: item.stock,
      }),
      pendingAction: {
        kind: 'mov_salida',
        payload: {
          tipo: 'salida',
          fecha: hoy(),
          destino,
          numero_documento: '',
          observacion: 'Registrado por JARVIS',
          detalles: [{ item_id: item.id, cantidad: Number(cantidad) }],
        },
        meta: { producto: item.nombre, cantidad, unidad: item.unidad_medida || 'und' },
      },
    };
  } catch (e) {
    console.error('prepareMovSalida', e);
    return { type: 'error', text: responses.error() };
  }
}

export async function prepareMovEntrada({ producto, cantidad, proveedor }) {
  try {
    const res = await itemService.getAll({ search: producto, limit: 20 });
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);

    if (data.length === 0) {
      return { type: 'error', text: responses.movProductoNoEncontrado({ producto }) };
    }
    if (data.length > 1) {
      return { type: 'error', text: responses.movProductoMultiples({ producto, count: data.length }) };
    }

    const item = data[0];
    return {
      type: 'pending',
      text: responses.movEntradaConfirmar({
        producto: item.nombre,
        cantidad,
        unidad: item.unidad_medida,
        proveedor,
      }),
      pendingAction: {
        kind: 'mov_entrada',
        payload: {
          tipo: 'entrada',
          fecha: hoy(),
          proveedor,
          numero_documento: '',
          observacion: 'Registrado por JARVIS',
          detalles: [{ item_id: item.id, cantidad: Number(cantidad) }],
        },
        meta: { producto: item.nombre, cantidad, unidad: item.unidad_medida || 'und' },
      },
    };
  } catch (e) {
    console.error('prepareMovEntrada', e);
    return { type: 'error', text: responses.error() };
  }
}

export async function executeMovimiento(pendingAction, usuarioEmail) {
  try {
    const payload = {
      ...pendingAction.payload,
      usuario_email: usuarioEmail || null,
    };
    await movimientoService.create(payload);
    return {
      text: responses.movExito({
        tipo: pendingAction.payload.tipo,
        producto: pendingAction.meta.producto,
        cantidad: pendingAction.meta.cantidad,
        unidad: pendingAction.meta.unidad,
      }),
      route: '/movimientos',
    };
  } catch (e) {
    console.error('executeMovimiento', e);
    const detalle = e.response?.data?.detail || null;
    return { text: responses.movError({ detalle }) };
  }
}

export function cancelMovimiento() {
  return { text: responses.movCancelado() };
}

// ⭐ NUEVO: consulta proactiva al abrir (stock bajo + movimientos hoy)
export async function actionProactiveGreeting() {
  try {
    const [stockRes, movRes] = await Promise.all([
      itemService.getAll({ limit: 5000 }),
      movimientoService.getAll({ fecha_desde: hoy(), fecha_hasta: hoy(), limit: 1 }),
    ]);
    const allItems = Array.isArray(stockRes.data) ? stockRes.data : (stockRes.data?.data || []);
    const stockBajoCount = allItems.filter(
      i => Number(i.stock) <= Number(i.stock_minimo || 5)
    ).length;
    const movimientosHoy = movRes.data?.total || 0;

    return {
      text: responses.proactiveGreeting({ stockBajoCount, movimientosHoy }),
      meta: { stockBajoCount, movimientosHoy },
    };
  } catch (e) {
    console.error('actionProactiveGreeting', e);
    return { text: responses.saludo() };
  }
}
// frontend/src/lib/jarvis/actions.js
// Handlers que consultan la API y devuelven { text, route? }

import { itemService, movimientoService } from '../../services/api';
import { responses } from './responses';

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

    // Múltiples coincidencias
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

// ✅ 3) Movimientos de hoy
export async function actionMovimientosHoy() {
  try {
    const fecha = hoy();
    const res = await movimientoService.getAll({
      fecha_desde: fecha,
      fecha_hasta: fecha,
      limit: 50,
    });
    const movimientos = res.data?.data || [];
    const total = res.data?.total || movimientos.length;
    return {
      text: responses.movimientosHoy({ total, ultimos: movimientos.slice(0, 3) }),
      route: '/movimientos',
    };
  } catch (e) {
    console.error('actionMovimientosHoy', e);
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

// ⭐ 5) Movimientos por categoría (hoy por defecto)
export async function actionMovimientosCategoria({ categoria }) {
  try {
    const fecha = hoy();
    const res = await movimientoService.getAll({
      fecha_desde: fecha,
      fecha_hasta: fecha,
      limit: 200,
    });
    const movimientos = res.data?.data || [];

    // Filtrar por categoría (la respuesta del backend incluye item_nombre, pero no categoria;
    // así que cruzamos con /items para obtener la categoría)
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
      }),
      route: '/movimientos',
    };
  } catch (e) {
    console.error('actionMovimientosCategoria', e);
    return { text: responses.error() };
  }
}

// ✅ 6) Navegación simple (preservada)
export function actionNav({ route, response }) {
  return { text: response, route };
}

// ✅ 7) Saludo
export function actionSaludo() {
  return { text: responses.saludo() };
}
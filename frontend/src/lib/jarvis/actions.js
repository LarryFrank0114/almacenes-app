// frontend/src/lib/jarvis/actions.js

import { itemService, movimientoService, warehouseService, jarvisService } from '../../services/api';
import { parseCommand as parseCommandLocal } from './intents';
import { responses } from './responses';
import { getDateRange, labelRango } from './helpers';

const hoy = () => new Date().toISOString().split('T')[0];

// ✅ Función para parsear usando IA (con fallback a reglas locales)
export async function procesarComandoIA(text) {
  try {
    const res = await jarvisService.parseCommand(text);
    const data = res.data;
    if (data && data.intent && data.intent !== 'UNKNOWN') {
      console.log('🧠 IA detectó:', data);
      return data;
    }
  } catch (e) {
    console.warn('⚠️ IA no disponible, usando reglas locales.', e);
  }
  console.log('⚙️ Usando reglas locales para:', text);
  return parseCommandLocal(text);
}

// ✅ 1) Precio de producto (Búsqueda tolerante a errores)
export async function actionPrecioProducto({ producto }) {
  try {
    const res = await itemService.getAll({ search: producto, limit: 50 });
    let data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    
    // Si falla, intentamos con la primera palabra
    if (data.length === 0) {
      const primeraPalabra = producto.split(' ')[0];
      const resFallback = await itemService.getAll({ search: primeraPalabra, limit: 50 });
      data = Array.isArray(resFallback.data) ? resFallback.data : (resFallback.data?.data || []);
    }

    if (data.length === 0) return { text: responses.precioProductoNoEncontrado({ producto }) };

    const palabras = producto.toLowerCase().split(' ').filter(p => p.length > 2);
    const similar = (a, b) => a.includes(b) || b.includes(a) || a.substring(0, 4) === b.substring(0, 4);

    const matches = data.filter(item => {
      const nombreLower = item.nombre.toLowerCase();
      return palabras.some(palabra => 
        nombreLower.split(' ').some(palabraProducto => similar(palabraProducto, palabra))
      );
    });

    const item = matches.length > 0 ? matches[0] : data[0];
    
    return {
      text: responses.precioProducto({ producto: item.nombre, precio: item.precio, moneda: 'S/' }),
      route: `/productos?search=${encodeURIComponent(item.nombre)}`,
    };
  } catch (e) {
    console.error('actionPrecioProducto', e);
    return { text: responses.error() };
  }
}

// ✅ 2) Stock de producto (Búsqueda tolerante a errores y URL limpia)
export async function actionStockProducto({ producto }) {
  try {
    const res = await itemService.getAll({ search: producto, limit: 50 });
    let data = Array.isArray(res.data) ? res.data : (res.data?.data || []);

    if (data.length === 0) {
      const primeraPalabra = producto.split(' ')[0];
      const resFallback = await itemService.getAll({ search: primeraPalabra, limit: 50 });
      data = Array.isArray(resFallback.data) ? resFallback.data : (resFallback.data?.data || []);
    }

    if (data.length === 0) {
      return { text: responses.stockProductoNoEncontrado({ producto }) };
    }

    const palabras = producto.toLowerCase().split(' ').filter(p => p.length > 2);
    const similar = (a, b) => a.includes(b) || b.includes(a) || a.substring(0, 4) === b.substring(0, 4);

    const matches = data.filter(item => {
      const nombreLower = item.nombre.toLowerCase();
      return palabras.some(palabra => 
        nombreLower.split(' ').some(palabraProducto => similar(palabraProducto, palabra))
      );
    });

    // ✅ TRUCO: Usamos la primera palabra (ej. "cemento") para la URL
    // Esto evita que la página de productos busque la frase con errores ("portnd")
    const palabraBusqueda = producto.split(' ')[0];
    const searchUrl = `/productos?search=${encodeURIComponent(palabraBusqueda)}`;

    if (matches.length === 1) {
      const item = matches[0];
      return {
        text: responses.stockProducto({ producto: item.nombre, cantidad: item.stock, unidad: item.unidad_medida }),
        route: searchUrl, // ✅ Usamos la palabra limpia
      };
    }

    if (matches.length > 1) {
      return {
        text: responses.stockProductoMultiples({ producto, count: matches.length }),
        route: searchUrl, // ✅ Usamos la palabra limpia
      };
    }

    const item = data[0];
    return {
      text: responses.stockProducto({ producto: item.nombre, cantidad: item.stock, unidad: item.unidad_medida }),
      route: searchUrl, // ✅ Usamos la palabra limpia
    };

  } catch (e) {
    console.error('actionStockProducto', e);
    return { text: responses.error() };
  }
}

// ✅ NUEVO: Mostrar productos de una categoría específica
export async function actionCategoriaProductos({ categoria }) {
  try {
    // Buscamos productos que tengan esa categoría
    const res = await itemService.getAll({ categoria: categoria, limit: 500 });
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);

    return {
      text: responses.categoriaProductos({ categoria, count: data.length }),
      route: `/productos?search=${encodeURIComponent(categoria)}`, // Redirige a la búsqueda general
    };
  } catch (e) {
    console.error('actionCategoriaProductos', e);
    return { text: responses.error() };
  }
}

// ✅ 3) Último movimiento
export async function actionUltimoMovimiento() {
  try {
    const res = await movimientoService.getAll({ limit: 5 });
    const movimientos = res.data?.data || [];
    if (movimientos.length === 0) return { text: responses.ultimoMovimientoNoEncontrado() };
    
    const ultimo = movimientos[0]; 
    const prod = ultimo.detalles && ultimo.detalles.length > 0 ? ultimo.detalles[0].item_nombre : 'productos';
    
    return {
      text: responses.ultimoMovimiento({
        usuario: ultimo.usuario_email || 'un usuario',
        tipo: ultimo.tipo,
        producto: prod,
        fecha: ultimo.fecha,
      }),
      route: '/movimientos',
    };
  } catch (e) {
    console.error('actionUltimoMovimiento', e);
    return { text: responses.error() };
  }
}

// ✅ 4) Quién soy
export function actionQuienSoy({ email, rol }) {
  return { text: responses.quienSoy({ email: email || 'Usuario', rol: rol || 'No asignado' }) };
}

// ✅ 5) Total de productos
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

// ✅ 6) Movimientos por rango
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

// ✅ 7) Productos con stock bajo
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

// ✅ 8) Movimientos por categoría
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

// ✅ 9) Stock por almacén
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

// ✅ 10) Top productos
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

// ✅ 11) Navegación
export function actionNav({ route, response }) {
  return { text: response, route };
}

// ✅ 12) Saludo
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
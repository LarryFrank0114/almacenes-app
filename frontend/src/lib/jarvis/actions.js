// frontend/src/lib/jarvis/actions.js

import { itemService, movimientoService, warehouseService, auditService } from '../../services/api';
import { responses } from './responses';
import { getDateRange, labelRango } from './helpers';

const hoy = () => new Date().toISOString().split('T')[0];

// ✅ NUEVO: Precio de producto
export async function actionPrecioProducto({ producto }) {
  try {
    const res = await itemService.getAll({ search: producto, limit: 20 });
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    if (data.length === 0) return { text: responses.precioProductoNoEncontrado({ producto }) };
    // Tomamos el primero o el que coincida exactamente
    const item = data[0];
    return {
      text: responses.precioProducto({ producto: item.nombre, precio: item.precio, moneda: 'S/' }),
      route: `/productos?search=${encodeURIComponent(item.nombre)}`,
    };
  } catch (e) {
    console.error('actionPrecioProducto', e);
    return { text: responses.error() };
  }
}

// ✅ NUEVO: Último movimiento
export async function actionUltimoMovimiento() {
  try {
    // Pedimos los últimos 5 para asegurar que haya detalles
    const res = await movimientoService.getAll({ limit: 5 });
    const movimientos = res.data?.data || [];
    if (movimientos.length === 0) return { text: responses.ultimoMovimientoNoEncontrado() };
    
    // Como no hay endpoint de "último", traemos todos y tomamos el de mayor ID o fecha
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

// ✅ NUEVO: Quién soy
export function actionQuienSoy({ email, rol }) {
  return { text: responses.quienSoy({ email: email || 'Usuario', rol: rol || 'No asignado' }) };
}

// ============ RESTO DE ACCIONES (Iguales a la versión anterior) ============
export async function actionStockProducto({ producto }) { /* ... igual ... */ }
export async function actionTotalProductos() { /* ... igual ... */ }
export async function actionMovimientosRango({ rango }) { /* ... igual ... */ }
export async function actionStockBajo() { /* ... igual ... */ }
export async function actionMovimientosCategoria({ categoria, rango = 'hoy' }) { /* ... igual ... */ }
export async function actionStockPorAlmacen({ almacen }) { /* ... igual ... */ }
export async function actionTopProductos({ cantidad = 5, criterio = 'stock' }) { /* ... igual ... */ }
export function actionNav({ route, response }) { return { text: response, route }; }
export function actionSaludo() { return { text: responses.saludo() }; }

// ============ EJECUTOR ============
export async function prepareMovSalida({ producto, cantidad, destino }) { /* ... igual ... */ }
export async function prepareMovEntrada({ producto, cantidad, proveedor }) { /* ... igual ... */ }
export async function executeMovimiento(pendingAction, usuarioEmail) { /* ... igual ... */ }
export function cancelMovimiento() { return { text: responses.movCancelado() }; }
export async function actionProactiveGreeting() { /* ... igual ... */ }
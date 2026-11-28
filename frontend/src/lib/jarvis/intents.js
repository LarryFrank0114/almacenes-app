// frontend/src/lib/jarvis/intents.js
// Parser de comandos: texto → { intent, entities }

// Normaliza el texto (minúsculas, sin tildes, sin signos)
function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,;:]/g, '')
    .trim();
}

// Mapa de intenciones (orden importa: las más específicas primero)
export function parseCommand(rawText) {
  const text = normalize(rawText);

  // 1) Stock bajo
  if (
    (text.includes('stock bajo') || text.includes('bajo stock')) ||
    (text.includes('productos') && text.includes('bajo'))
  ) {
    return { intent: 'STOCK_BAJO', entities: {} };
  }

  // 2) Total de productos
  if (
    text.includes('cuantos productos') ||
    text.includes('total de productos') ||
    text.includes('cuantos items') ||
    (text.includes('productos') && text.includes('total'))
  ) {
    return { intent: 'TOTAL_PRODUCTOS', entities: {} };
  }

  // 3) Movimientos por categoría
  // Ej: "de la categoria diario dictame los cambios realizados"
  const categoriaMatch = text.match(/categoria\s+["']?([a-z0-9\s\-_]+?)["']?(?:\s|$|,|\.|dictame|dime|muestra|lista)/);
  if (categoriaMatch && (text.includes('movimiento') || text.includes('cambio') || text.includes('cambios'))) {
    return {
      intent: 'MOVIMIENTOS_CATEGORIA',
      entities: { categoria: categoriaMatch[1].trim() },
    };
  }

  // 4) Movimientos de hoy
  if (
    (text.includes('movimiento') || text.includes('movimientos')) &&
    (text.includes('hoy') || text.includes('del dia'))
  ) {
    return { intent: 'MOVIMIENTOS_HOY', entities: {} };
  }

  // 5) Stock de un producto específico
  // Ej: "cual es el stock de cemento portland"
  const stockMatch = text.match(/stock\s+(?:de|del|para)\s+(.+?)(?:\?|$)/);
  if (stockMatch) {
    return {
      intent: 'STOCK_PRODUCTO',
      entities: { producto: stockMatch[1].trim() },
    };
  }

  // 6) Navegación (comportamiento actual preservado)
  if (text.includes('producto') || text.includes('inventario')) {
    return { intent: 'NAV', entities: { route: '/productos', response: 'Abriendo el módulo de productos, señor.' } };
  }
  if (text.includes('movimiento')) {
    return { intent: 'NAV', entities: { route: '/movimientos', response: 'Accediendo al registro de movimientos.' } };
  }
  if (text.includes('almacen')) {
    return { intent: 'NAV', entities: { route: '/almacenes', response: 'Mostrando la gestión de almacenes.' } };
  }
  if (text.includes('dashboard') || text.includes('inicio') || text.includes('resumen')) {
    return { intent: 'NAV', entities: { route: '/', response: 'Volviendo al panel principal.' } };
  }
  if (text.includes('auditoria')) {
    return { intent: 'NAV', entities: { route: '/auditoria', response: 'Abriendo el historial de auditoría.' } };
  }
  if (text.includes('hola') || text.includes('hey') || text.includes('buenos dias') || text.includes('buenas tardes') || text.includes('buenas noches')) {
    return { intent: 'SALUDO', entities: {} };
  }

  return { intent: 'UNKNOWN', entities: {} };
}
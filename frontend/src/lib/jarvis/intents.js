// frontend/src/lib/jarvis/intents.js
// Parser de comandos: texto → { intent, entities }

function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,;:]/g, '')
    .trim();
}

// ✅ NUEVO: quita el prefijo "jarvis" si está presente
function stripWakeWord(text) {
  return text.replace(/^\s*jarvis[,\s]+/i, '').trim();
}

export function parseCommand(rawText) {
  const text = normalize(stripWakeWord(rawText));

  // ============ CONFIRMACIÓN / CANCELACIÓN (prioridad alta) ============
  if (/^(si|confirmar|confirmo|dale|ok|okay|adelante|procede|ejecuta)$/.test(text)) {
    return { intent: 'CONFIRMAR', entities: {} };
  }
  if (/^(no|cancelar|cancela|abortar|aborta|detente)$/.test(text)) {
    return { intent: 'CANCELAR', entities: {} };
  }

  // ============ EJECUTOR: ENTRADA / SALIDA ============
  // Salida: "registra una salida de 10 cementos para la obra A"
  //         "salida de 10 cementos para la obra A"
  //         "saca 10 cementos para la obra A"
  const salidaMatch = text.match(
    /(?:registra(?:r)?\s+(?:una\s+)?salida|salida|saca(?:r)?)\s+de\s+(\d+(?:[.,]\d+)?)\s+(?:unidades?\s+de\s+)?(.+?)\s+para\s+(?:la\s+|el\s+)?(.+)$/
  );
  if (salidaMatch) {
    return {
      intent: 'MOV_SALIDA',
      entities: {
        cantidad: parseFloat(salidaMatch[1].replace(',', '.')),
        producto: salidaMatch[2].trim(),
        destino: salidaMatch[3].trim(),
      },
    };
  }

  // Entrada: "registra una entrada de 50 cementos del proveedor X"
  //          "entrada de 50 cementos del proveedor X"
  const entradaMatch = text.match(
    /(?:registra(?:r)?\s+(?:una\s+)?entrada|entrada)\s+de\s+(\d+(?:[.,]\d+)?)\s+(?:unidades?\s+de\s+)?(.+?)\s+del?\s+proveedor\s+(.+)$/
  );
  if (entradaMatch) {
    return {
      intent: 'MOV_ENTRADA',
      entities: {
        cantidad: parseFloat(entradaMatch[1].replace(',', '.')),
        producto: entradaMatch[2].trim(),
        proveedor: entradaMatch[3].trim(),
      },
    };
  }

  // ============ CONSULTAS (existentes) ============
  if (
    (text.includes('stock bajo') || text.includes('bajo stock')) ||
    (text.includes('productos') && text.includes('bajo'))
  ) {
    return { intent: 'STOCK_BAJO', entities: {} };
  }

  if (
    text.includes('cuantos productos') ||
    text.includes('total de productos') ||
    text.includes('cuantos items') ||
    (text.includes('productos') && text.includes('total'))
  ) {
    return { intent: 'TOTAL_PRODUCTOS', entities: {} };
  }

  const categoriaMatch = text.match(/categoria\s+["']?([a-z0-9\s\-_]+?)["']?(?:\s|$|,|\.|dictame|dime|muestra|lista)/);
  if (categoriaMatch && (text.includes('movimiento') || text.includes('cambio') || text.includes('cambios'))) {
    return {
      intent: 'MOVIMIENTOS_CATEGORIA',
      entities: { categoria: categoriaMatch[1].trim() },
    };
  }

  if (
    (text.includes('movimiento') || text.includes('movimientos')) &&
    (text.includes('hoy') || text.includes('del dia'))
  ) {
    return { intent: 'MOVIMIENTOS_HOY', entities: {} };
  }

  const stockMatch = text.match(/stock\s+(?:de|del|para)\s+(.+?)(?:\?|$)/);
  if (stockMatch) {
    return {
      intent: 'STOCK_PRODUCTO',
      entities: { producto: stockMatch[1].trim() },
    };
  }

  // ============ NAVEGACIÓN ============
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
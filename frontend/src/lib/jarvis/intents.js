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

function stripWakeWord(text) {
  return text.replace(/^\s*jarvis[,\s]+/i, '').trim();
}

// ✅ Detecta el rango de fecha mencionado en el texto
function detectRango(text) {
  if (text.includes('ayer')) return 'ayer';
  if (text.includes('semana') || text.includes('7 dias') || text.includes('siete dias')) return 'semana';
  if (text.includes('mes pasado')) return 'mes_pasado';
  if (text.includes('este mes') || text.includes('del mes')) return 'mes';
  return 'hoy';
}

export function parseCommand(rawText) {
  const text = normalize(stripWakeWord(rawText));

  // ============ CONFIRMACIÓN / CANCELACIÓN ============
  if (/^(si|confirmar|confirmo|dale|ok|okay|adelante|procede|ejecuta)$/.test(text)) {
    return { intent: 'CONFIRMAR', entities: {} };
  }
  if (/^(no|cancelar|cancela|abortar|aborta|detente)$/.test(text)) {
    return { intent: 'CANCELAR', entities: {} };
  }

  // ============ EJECUTOR: ENTRADA / SALIDA ============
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

  // ============ ⭐ NUEVO: STOCK POR ALMACÉN ============
  // Ej: "cuanto stock hay en el almacen principal"
  const stockAlmacenMatch = text.match(
    /(?:cuanto\s+)?stock\s+(?:hay\s+)?en\s+(?:el\s+|la\s+)?almacen\s+(.+)$/
  );
  if (stockAlmacenMatch) {
    return {
      intent: 'STOCK_POR_ALMACEN',
      entities: { almacen: stockAlmacenMatch[1].trim() },
    };
  }

  // ============ ⭐ NUEVO: TOP PRODUCTOS ============
  // Ej: "leeme los 5 productos con mas stock" / "los 3 productos mas caros"
  const topMatch = text.match(
    /(?:leeme|dime|muestra|lista)\s+(?:los\s+)?(\d+)\s+productos?\s+(?:con\s+)?mas\s+(stock|caros|precio|costosos)/
  );
  if (topMatch) {
    return {
      intent: 'TOP_PRODUCTOS',
      entities: {
        cantidad: parseInt(topMatch[1], 10) || 5,
        criterio: topMatch[2] === 'stock' ? 'stock' : 'precio',
      },
    };
  }

  // ============ CONSULTAS EXISTENTES ============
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
      entities: { categoria: categoriaMatch[1].trim(), rango: detectRango(text) },
    };
  }

  // ✅ Movimientos con rango flexible (hoy, ayer, semana, mes)
  if (text.includes('movimiento') || text.includes('movimientos')) {
    return {
      intent: 'MOVIMIENTOS_RANGO',
      entities: { rango: detectRango(text) },
    };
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
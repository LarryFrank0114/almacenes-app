// frontend/src/lib/jarvis/responses.js
// Plantillas de respuesta hablada (tono formal, "señor")

export const responses = {
  saludo: () => 'Hola, señor. ¿En qué puedo ayudarle hoy?',

  unknown: () =>
    'Lo siento, no he entendido el comando. Puede decirme: "stock de cemento", "cuántos productos hay", "movimientos de hoy", "de la categoría diario dictame los cambios", o "registra una salida de 10 cementos para la obra A".',

  stockProducto: ({ producto, cantidad, unidad }) =>
    `El producto ${producto} tiene ${cantidad} ${unidad || 'unidades'} disponibles, señor.`,

  stockProductoNoEncontrado: ({ producto }) =>
    `No encontré coincidencias para "${producto}", señor.`,

  stockProductoMultiples: ({ producto, count }) =>
    `Encontré ${count} coincidencias para "${producto}", señor. Abriendo la búsqueda.`,

  totalProductos: ({ total }) =>
    `Actualmente hay ${total} productos registrados en el sistema, señor.`,

  movimientosHoy: ({ total, ultimos }) => {
    if (total === 0) return 'No se registraron movimientos hoy, señor.';
    const resumen = ultimos
      .map(m => `${m.tipo === 'entrada' ? 'entrada' : 'salida'} de ${m.detalles?.length || 0} producto(s)`)
      .join(', ');
    return `Hoy hubo ${total} movimiento(s), señor. Los últimos: ${resumen}.`;
  },

  stockBajo: ({ items }) => {
    if (items.length === 0) return 'No hay productos con stock bajo, señor.';
    const lista = items
      .slice(0, 5)
      .map(i => `${i.nombre} con ${i.stock} ${i.unidad_medida || 'unidades'}`)
      .join(', ');
    return `Hay ${items.length} producto(s) con stock bajo, señor. Los primeros: ${lista}.`;
  },

  movimientosCategoria: ({ categoria, total, movimientos }) => {
    if (total === 0) {
      return `No encontré movimientos para la categoría "${categoria}" hoy, señor.`;
    }
    const detalle = movimientos
      .slice(0, 5)
      .map(m => {
        const prods = (m.detalles || []).map(d => d.item_nombre).filter(Boolean).join(', ');
        return `${m.tipo === 'entrada' ? 'entrada' : 'salida'} de ${prods || 'productos'}`;
      })
      .join('; ');
    return `En la categoría "${categoria}" hubo ${total} movimiento(s) hoy, señor. Detalle: ${detalle}.`;
  },

  error: () => 'Lo siento, señor. Ocurrió un error al consultar los datos.',

  // ============ EJECUTOR ============
  movProductoNoEncontrado: ({ producto }) =>
    `No encontré el producto "${producto}", señor. Por favor, sea más específico.`,

  movProductoMultiples: ({ producto, count }) =>
    `Encontré ${count} productos que coinciden con "${producto}", señor. Por favor, sea más específico.`,

  movSalidaConfirmar: ({ producto, cantidad, unidad, destino, stockActual }) =>
    `Entendido, señor. Salida de ${cantidad} ${unidad || 'unidades'} de ${producto} para ${destino}. Stock actual: ${stockActual}. ¿Confirma?`,

  movEntradaConfirmar: ({ producto, cantidad, unidad, proveedor }) =>
    `Entendido, señor. Entrada de ${cantidad} ${unidad || 'unidades'} de ${producto} del proveedor ${proveedor}. ¿Confirma?`,

  movStockInsuficiente: ({ producto, stockActual, solicitado }) =>
    `No es posible, señor. Solo hay ${stockActual} unidades de ${producto} y solicita ${solicitado}.`,

  movExito: ({ tipo, producto, cantidad, unidad }) =>
    `Movimiento registrado, señor. ${tipo === 'entrada' ? 'Entrada' : 'Salida'} de ${cantidad} ${unidad || 'unidades'} de ${producto}.`,

  movError: ({ detalle }) =>
    `No pude registrar el movimiento, señor. ${detalle || 'Intente nuevamente.'}`,

  movCancelado: () => 'Cancelado, señor.',

  sinPendiente: () => 'No hay ninguna acción pendiente de confirmar, señor.',

  wakeActivado: () => 'Modo de escucha pasiva activado, señor. Diga "Jarvis" para activarme.',

  wakeDesactivado: () => 'Modo de escucha pasiva desactivado, señor.',
};
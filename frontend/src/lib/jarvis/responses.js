// frontend/src/lib/jarvis/responses.js
// Plantillas de respuesta hablada (tono formal, "señor")

export const responses = {
  saludo: () => 'Hola, señor. ¿En qué puedo ayudarle hoy?',

  unknown: () =>
    'Lo siento, no he entendido el comando. Puede decirme: "stock de cemento", "cuántos productos hay", "movimientos de hoy", o "de la categoría diario dictame los cambios".',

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
};
// frontend/src/lib/jarvis/responses.js

export const responses = {
  saludo: () => 'Hola, señor. ¿En qué puedo ayudarle hoy?',
  unknown: () => 'Lo siento, no he entendido el comando. Puede decirme: "stock de cemento", "precio del cemento", "muéstrame categoría diario", "quién hizo el último movimiento", o "registra una salida de 10 cementos para la obra A".',
  
  stockProducto: ({ producto, cantidad, unidad }) => `El producto ${producto} tiene ${cantidad} ${unidad || 'unidades'} disponibles, señor.`,
  stockProductoNoEncontrado: ({ producto }) => `No encontré coincidencias para "${producto}", señor.`,
  stockProductoMultiples: ({ producto, count }) => `Encontré ${count} coincidencias para "${producto}", señor. Abriendo la búsqueda.`,
  
  precioProducto: ({ producto, precio, moneda }) => `El precio de ${producto} es de ${moneda || 'S/'} ${precio}, señor.`,
  precioProductoNoEncontrado: ({ producto }) => `No encontré el producto "${producto}" para consultar su precio, señor.`,
  ultimoMovimiento: ({ usuario, tipo, producto, fecha }) => `El último movimiento fue una ${tipo} de ${producto}, registrado por ${usuario} el ${fecha}, señor.`,
  ultimoMovimientoNoEncontrado: () => `No encontré movimientos recientes, señor.`,
  quienSoy: ({ email, rol }) => `Usted es ${email} y tiene el rol de ${rol}, señor.`,

  totalProductos: ({ total }) => `Actualmente hay ${total} productos registrados en el sistema, señor.`,
  movimientosRango: ({ total, ultimos, rangoLabel }) => {
    if (total === 0) return `No se registraron movimientos ${rangoLabel}, señor.`;
    const resumen = ultimos.map(m => `${m.tipo === 'entrada' ? 'entrada' : 'salida'} de ${m.detalles?.length || 0} producto(s)`).join(', ');
    return `En ${rangoLabel} hubo ${total} movimiento(s), señor. Los últimos: ${resumen}.`;
  },
  stockBajo: ({ items }) => {
    if (items.length === 0) return 'No hay productos con stock bajo, señor.';
    const lista = items.slice(0, 5).map(i => `${i.nombre} con ${i.stock} ${i.unidad_medida || 'unidades'}`).join(', ');
    return `Hay ${items.length} producto(s) con stock bajo, señor. Los primeros: ${lista}.`;
  },
  movimientosCategoria: ({ categoria, total, movimientos, rangoLabel }) => {
    if (total === 0) return `No encontré movimientos para la categoría "${categoria}" ${rangoLabel}, señor.`;
    const detalle = movimientos.slice(0, 5).map(m => {
      const prods = (m.detalles || []).map(d => d.item_nombre).filter(Boolean).join(', ');
      return `${m.tipo === 'entrada' ? 'entrada' : 'salida'} de ${prods || 'productos'}`;
    }).join('; ');
    return `En la categoría "${categoria}" hubo ${total} movimiento(s) ${rangoLabel}, señor. Detalle: ${detalle}.`;
  },
  stockPorAlmacen: ({ almacen, totalProductos, totalStock }) => `El almacén ${almacen} tiene ${totalProductos} producto(s) con un stock total de ${totalStock} unidades, señor.`,
  stockPorAlmacenNoEncontrado: ({ almacen }) => `No encontré el almacén "${almacen}", señor.`,
  stockPorAlmacenMultiples: ({ almacen, count }) => `Encontré ${count} almacenes que coinciden con "${almacen}", señor. Sea más específico.`,
  topProductos: ({ criterio, items }) => {
    if (items.length === 0) return 'No hay productos para listar, señor.';
    const lista = items.map(i => criterio === 'stock' ? `${i.nombre} con ${i.stock} ${i.unidad_medida || 'unidades'}` : `${i.nombre} a ${i.precio} soles`).join(', ');
    return `Los productos con más ${criterio === 'stock' ? 'stock' : 'precio'} son: ${lista}.`;
  },
  
  // ✅ NUEVO: Respuesta para categoría de productos
  categoriaProductos: ({ categoria, count }) => {
    if (count === 0) return `No encontré productos en la categoría "${categoria}", señor.`;
    return `Encontré ${count} productos en la categoría "${categoria}". Abriendo la lista, señor.`;
  },

  proactiveGreeting: ({ stockBajoCount, movimientosHoy }) => {
    const partes = [];
    if (stockBajoCount > 0) partes.push(`${stockBajoCount} producto(s) con stock bajo`);
    if (movimientosHoy > 0) partes.push(`${movimientosHoy} movimiento(s) registrados hoy`);
    if (partes.length === 0) return 'Buenos días, señor. Todo en orden.';
    return `Buenos días, señor. Le informo: ${partes.join(' y ')}.`;
  },
  error: () => 'Lo siento, señor. Ocurrió un error al consultar los datos.',
  
  movProductoNoEncontrado: ({ producto }) => `No encontré el producto "${producto}", señor. Por favor, sea más específico.`,
  movProductoMultiples: ({ producto, count }) => `Encontré ${count} productos que coinciden con "${producto}", señor. Por favor, sea más específico.`,
  movSalidaConfirmar: ({ producto, cantidad, unidad, destino, stockActual }) => `Entendido, señor. Salida de ${cantidad} ${unidad || 'unidades'} de ${producto} para ${destino}. Stock actual: ${stockActual}. ¿Confirma?`,
  movEntradaConfirmar: ({ producto, cantidad, unidad, proveedor }) => `Entendido, señor. Entrada de ${cantidad} ${unidad || 'unidades'} de ${producto} del proveedor ${proveedor}. ¿Confirma?`,
  movStockInsuficiente: ({ producto, stockActual, solicitado }) => `No es posible, señor. Solo hay ${stockActual} unidades de ${producto} y solicita ${solicitado}.`,
  movExito: ({ tipo, producto, cantidad, unidad }) => `Movimiento registrado, señor. ${tipo === 'entrada' ? 'Entrada' : 'Salida'} de ${cantidad} ${unidad || 'unidades'} de ${producto}.`,
  movError: ({ detalle }) => `No pude registrar el movimiento, señor. ${detalle || 'Intente nuevamente.'}`,
  movCancelado: () => 'Cancelado, señor.',
  sinPendiente: () => 'No hay ninguna acción pendiente de confirmar, señor.',
  wakeActivado: () => 'Modo de escucha pasiva activado, señor. Diga "Jarvis" para activarme.',
  wakeDesactivado: () => 'Modo de escucha pasiva desactivado, señor.',
};
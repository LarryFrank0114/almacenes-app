// frontend/src/lib/jarvis/helpers.js
// Utilidades: rangos de fecha + formateo

// ✅ Devuelve { desde, hasta } según el rango solicitado
export function getDateRange(rango) {
  const hoy = new Date();
  const fmt = (d) => d.toISOString().split('T')[0];

  switch (rango) {
    case 'ayer': {
      const ayer = new Date(hoy);
      ayer.setDate(ayer.getDate() - 1);
      return { desde: fmt(ayer), hasta: fmt(ayer) };
    }
    case 'semana': {
      const inicio = new Date(hoy);
      inicio.setDate(inicio.getDate() - 6); // últimos 7 días incluyendo hoy
      return { desde: fmt(inicio), hasta: fmt(hoy) };
    }
    case 'mes': {
      const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      return { desde: fmt(inicio), hasta: fmt(hoy) };
    }
    case 'mes_pasado': {
      const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
      const fin = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
      return { desde: fmt(inicio), hasta: fmt(fin) };
    }
    case 'hoy':
    default: {
      return { desde: fmt(hoy), hasta: fmt(hoy) };
    }
  }
}

// ✅ Etiqueta legible para el rango
export function labelRango(rango) {
  const map = {
    hoy: 'hoy',
    ayer: 'ayer',
    semana: 'esta semana',
    mes: 'este mes',
    mes_pasado: 'el mes pasado',
  };
  return map[rango] || 'hoy';
}

// ✅ Formatea moneda
export function fmtMoney(n) {
  return `S/ ${Number(n || 0).toFixed(2)}`;
}

// ✅ Formatea número con separador de miles
export function fmtNum(n) {
  return Number(n || 0).toLocaleString('es-PE');
}
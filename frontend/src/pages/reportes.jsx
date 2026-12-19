'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { itemService, warehouseService } from '../services/api';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
} from 'chart.js';
import {
  FiDownload, FiPrinter, FiTrendingUp, FiFilter,
  FiFileText, FiPackage, FiEye, FiCalendar
} from 'react-icons/fi';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

export default function Reportes() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');

  // ✅ NUEVO: estados para Kardex y Categoría DIARIO
  const [fechaKardex, setFechaKardex] = useState(new Date().toISOString().split('T')[0]);
  const [kardex, setKardex] = useState(null);
  const [loadingKardex, setLoadingKardex] = useState(false);

  const [fechaDesde, setFechaDesde] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
  });
  const [fechaHasta, setFechaHasta] = useState(new Date().toISOString().split('T')[0]);
  const [diario, setDiario] = useState(null);
  const [loadingDiario, setLoadingDiario] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  // ✅ NUEVO: Alerta fin de jornada (>= 20h) si es admin y no descargó hoy
  useEffect(() => {
    if (!user?.email) return;
    const ahora = new Date();
    const hora = ahora.getHours();
    const key = `kardex_descargado_${ahora.toISOString().split('T')[0]}`;
    const yaDescargo = localStorage.getItem(key) === '1';
    const esAdmin = user.role === 'admin';

    if (hora >= 20 && !yaDescargo && esAdmin) {
      setTimeout(() => {
        toast((t) => (
          <div className="space-y-2">
            <p className="text-white font-semibold">🌙 Fin de jornada</p>
            <p className="text-sm text-gray-300">¿Descargamos el Kardex del día?</p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  descargarKardex();
                  localStorage.setItem(key, '1');
                  toast.dismiss(t.id);
                }}
                className="px-3 py-1.5 rounded-lg bg-neon-blue/30 text-white text-sm"
              >
                Descargar
              </button>
              <button
                onClick={() => toast.dismiss(t.id)}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 text-sm"
              >
                Ahora no
              </button>
            </div>
          </div>
        ), { duration: 15000, position: 'bottom-right' });
      }, 1500);
    }
  }, [user?.email]);

  const fetchData = async () => {
    try {
      const [itemsRes, warehousesRes] = await Promise.all([
        itemService.getAll({ limit: 5000 }),
        warehouseService.getAll()
      ]);
      
      const itemsData = Array.isArray(itemsRes.data) 
        ? itemsRes.data 
        : (itemsRes.data?.data || []);
      
      const warehousesData = Array.isArray(warehousesRes.data) 
        ? warehousesRes.data 
        : (warehousesRes.data?.data || []);
      
      setItems(itemsData);
      setWarehouses(warehousesData);
    } catch (error) {
      console.error('Error:', error);
      toast.error('Error al cargar datos');
    } finally {
      setLoading(false);
    }
  };

  // ========================================================
  // ✅ KARDEX DEL DÍA
  // ========================================================
  const fetchKardex = async () => {
    try {
      setLoadingKardex(true);
      const res = await api.get('/reportes/kardex-diario', { params: { fecha: fechaKardex } });
      setKardex(res.data);
    } catch (e) {
      toast.error('Error al cargar Kardex');
    } finally {
      setLoadingKardex(false);
    }
  };

  const descargarKardex = async () => {
    try {
      toast.loading('Generando Kardex...', { id: 'kardex' });
      const res = await api.get('/reportes/kardex-diario/export', {
        params: { fecha: fechaKardex },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `kardex_diario_${fechaKardex}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('✅ Kardex descargado', { id: 'kardex' });
    } catch (e) {
      toast.error('❌ Error al descargar Kardex', { id: 'kardex' });
    }
  };

  // ========================================================
  // ✅ CATEGORÍA DIARIO
  // ========================================================
  const fetchDiario = async () => {
    try {
      setLoadingDiario(true);
      const res = await api.get('/reportes/categoria-diario', {
        params: { fecha_desde: fechaDesde, fecha_hasta: fechaHasta },
      });
      setDiario(res.data);
    } catch (e) {
      toast.error('Error al cargar Categoría DIARIO');
    } finally {
      setLoadingDiario(false);
    }
  };

  const descargarDiario = async () => {
    try {
      toast.loading('Generando reporte...', { id: 'diario' });
      const res = await api.get('/reportes/categoria-diario/export', {
        params: { fecha_desde: fechaDesde, fecha_hasta: fechaHasta },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `categoria_diario_${fechaDesde}_${fechaHasta}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('✅ Reporte descargado', { id: 'diario' });
    } catch (e) {
      toast.error('❌ Error al descargar reporte', { id: 'diario' });
    }
  };

  // ========================================================
  // (Resto de tu lógica existente)
  // ========================================================
  const safeItems = Array.isArray(items) ? items : [];
  const safeWarehouses = Array.isArray(warehouses) ? warehouses : [];

  const getFilteredItems = () => {
    if (selectedWarehouse === 'all') return safeItems;
    return safeItems.filter(item => item.almacen_id === parseInt(selectedWarehouse));
  };

  const filteredItems = getFilteredItems();

  const exportToExcel = () => {
    try {
      const warehouseName = selectedWarehouse === 'all' 
        ? 'Todos los almacenes' 
        : safeWarehouses.find(w => w.id === parseInt(selectedWarehouse))?.nombre || 'Seleccionado';

      const exportData = filteredItems.map(item => ({
        'Código': item.codigo,
        'Nombre': item.nombre,
        'Categoría': item.categoria || 'Sin categoría',
        'Stock': item.stock,
        'Stock Mínimo': item.stock_minimo || 5,
        'Precio': item.precio,
        'Almacén': safeWarehouses.find(w => w.id === item.almacen_id)?.nombre || 'N/A'
      }));

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Productos');
      XLSX.writeFile(wb, `reporte_${warehouseName}_${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success(`✅ Reporte exportado a Excel (${warehouseName})`);
    } catch (error) {
      toast.error('❌ Error al exportar');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-gray-400 animate-pulse">Cargando reportes...</p>
        </div>
      </div>
    );
  }

  const stockByWarehouse = safeWarehouses.map(w => ({
    label: w.nombre,
    value: filteredItems.filter(i => i.almacen_id === w.id).reduce((sum, i) => sum + i.stock, 0)
  }));

  const categories = [...new Set(filteredItems.map(i => i.categoria).filter(Boolean))];
  const categoryData = categories.map(cat => ({
    label: cat,
    value: filteredItems.filter(i => i.categoria === cat).length
  }));

  const barData = {
    labels: stockByWarehouse.map(d => d.label),
    datasets: [{
      label: 'Stock',
      data: stockByWarehouse.map(d => d.value),
      backgroundColor: ['#00d4ff', '#00ff87', '#ff00e5', '#9b59b6', '#f59e0b'],
      borderRadius: 8,
    }]
  };

  const doughnutData = {
    labels: categoryData.map(d => d.label),
    datasets: [{
      data: categoryData.map(d => d.value),
      backgroundColor: ['#00d4ff', '#00ff87', '#ff00e5', '#9b59b6', '#f59e0b', '#ef4444'],
      borderWidth: 2,
      borderColor: '#0a0a0f',
    }]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#9ca3af', font: { size: 12 } } }
    },
    scales: {
      y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#9ca3af' } },
      x: { grid: { display: false }, ticks: { color: '#9ca3af' } }
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold neon-text-blue">
            Reportes
          </h1>
          <p className="text-gray-400 mt-1">Análisis detallado de tu inventario</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={exportToExcel}
            className="btn-neon text-white flex items-center gap-2"
          >
            <FiDownload className="w-4 h-4" />
            Exportar Excel
          </button>
          <button
            onClick={() => window.print()}
            className="btn-glass text-white flex items-center gap-2"
          >
            <FiPrinter className="w-4 h-4" />
            Imprimir
          </button>
        </div>
      </div>

      {/* ✅ NUEVO: KARDEX DIARIO */}
      <div className="glass rounded-2xl p-6 border border-white/5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <FiFileText className="w-5 h-5 text-neon-blue" /> Kardex del Día
          </h2>
          <div className="flex gap-2 flex-wrap">
            <input
              type="date"
              value={fechaKardex}
              onChange={(e) => setFechaKardex(e.target.value)}
              className="input-glass text-sm"
            />
            <button
              onClick={fetchKardex}
              disabled={loadingKardex}
              className="btn-neon text-white flex items-center gap-2 px-3 py-2"
            >
              <FiEye className="w-4 h-4" /> {loadingKardex ? 'Cargando...' : 'Ver'}
            </button>
            <button
              onClick={descargarKardex}
              className="btn-glass text-white flex items-center gap-2 px-3 py-2"
            >
              <FiDownload className="w-4 h-4" /> Excel
            </button>
          </div>
        </div>

        {kardex && (
          <div>
            <p className="text-sm text-gray-400 mb-3">
              Movimientos totales: <span className="text-neon-green font-bold">{kardex.total_movimientos}</span>
            </p>
            <div className="max-h-80 overflow-y-auto space-y-1">
              {kardex.items.length === 0 ? (
                <p className="text-center text-gray-500 py-6 text-sm">Sin movimientos este día</p>
              ) : (
                kardex.items.map(it => (
                  <div key={it.item_id} className="glass rounded-lg p-2 flex justify-between text-xs">
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-medium truncate">{it.nombre}</p>
                      <p className="text-gray-400">{it.codigo}</p>
                    </div>
                    <div className="flex gap-3 text-right">
                      <div>
                        <p className="text-neon-green">+{it.ingresos}</p>
                        <p className="text-neon-pink">-{it.egresos}</p>
                      </div>
                      <div className="text-white font-bold">
                        <p>{it.stock_actual}</p>
                        <p className="text-gray-500 text-[10px]">{it.unidad}</p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* ✅ NUEVO: CATEGORÍA DIARIO */}
      <div className="glass rounded-2xl p-6 border border-white/5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <FiPackage className="w-5 h-5 text-neon-blue" /> Categoría DIARIO
          </h2>
          <div className="flex gap-2 flex-wrap items-center">
            <div className="flex items-center gap-1">
              <FiCalendar className="w-4 h-4 text-gray-500" />
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
                className="input-glass text-sm"
              />
            </div>
            <span className="text-gray-500">→</span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="input-glass text-sm"
            />
            <button
              onClick={fetchDiario}
              disabled={loadingDiario}
              className="btn-neon text-white flex items-center gap-2 px-3 py-2"
            >
              <FiEye className="w-4 h-4" /> {loadingDiario ? 'Cargando...' : 'Ver'}
            </button>
            <button
              onClick={descargarDiario}
              className="btn-glass text-white flex items-center gap-2 px-3 py-2"
            >
              <FiDownload className="w-4 h-4" /> Excel
            </button>
          </div>
        </div>

        {diario && (
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-black/80">
                <tr className="text-gray-400 border-b border-white/10">
                  <th className="text-left py-2 px-1">Material</th>
                  <th className="text-right py-2 px-1">Inicial</th>
                  <th className="text-right py-2 px-1 text-neon-green">Ingresos</th>
                  <th className="text-right py-2 px-1 text-neon-pink">Egresos</th>
                  <th className="text-right py-2 px-1">Actual</th>
                </tr>
              </thead>
              <tbody>
                {diario.items.map(it => (
                  <tr key={it.item_id} className="border-b border-white/5">
                    <td className="py-2 px-1">
                      <p className="text-white truncate max-w-[260px]">{it.nombre}</p>
                      <p className="text-gray-500 text-[10px]">{it.codigo}</p>
                    </td>
                    <td className="text-right text-gray-300 py-2 px-1">{it.stock_inicial}</td>
                    <td className="text-right text-neon-green py-2 px-1">+{it.ingresos}</td>
                    <td className="text-right text-neon-pink py-2 px-1">-{it.egresos}</td>
                    <td className="text-right text-white font-bold py-2 px-1">{it.stock_actual}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filtro por almacén */}
      <div className="glass rounded-2xl p-4 border border-white/5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex items-center gap-2">
            <FiFilter className="w-4 h-4 text-neon-blue" />
            <span className="text-sm text-gray-400">Filtrar por almacén:</span>
          </div>
          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="input-glass text-sm"
            style={{
              backgroundColor: 'rgba(255,255,255,0.05)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.1)',
              minWidth: '180px'
            }}
          >
            <option value="all" className="bg-crystal-dark text-white">Todos los almacenes</option>
            {safeWarehouses.map(w => (
              <option key={w.id} value={w.id} className="bg-crystal-dark text-white">
                {w.nombre}
              </option>
            ))}
          </select>
          <span className="text-xs text-gray-400 ml-auto">
            {filteredItems.length} productos encontrados
          </span>
        </div>
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass rounded-2xl p-6 border border-white/5">
          <h3 className="text-lg font-semibold text-white mb-4">Stock por Almacén</h3>
          <div className="h-64">
            <Bar data={barData} options={chartOptions} />
          </div>
        </div>
        <div className="glass rounded-2xl p-6 border border-white/5">
          <h3 className="text-lg font-semibold text-white mb-4">Distribución por Categoría</h3>
          <div className="h-64">
            <Doughnut data={doughnutData} options={chartOptions} />
          </div>
        </div>
      </div>

      {/* Resumen */}
      <div className="glass rounded-2xl p-6 border border-white/5">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <FiTrendingUp className="w-5 h-5 text-neon-green" />
          Resumen General
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="glass rounded-xl p-4">
            <p className="text-sm text-gray-400">Total Productos</p>
            <p className="text-2xl font-bold text-neon-blue">{filteredItems.length}</p>
          </div>
          <div className="glass rounded-xl p-4">
            <p className="text-sm text-gray-400">Stock Total</p>
            <p className="text-2xl font-bold text-neon-green">
              {filteredItems.reduce((sum, i) => sum + (i.stock || 0), 0)}
            </p>
          </div>
          <div className="glass rounded-xl p-4">
            <p className="text-sm text-gray-400">Valor Total</p>
            <p className="text-2xl font-bold text-neon-pink">
              S/. {filteredItems.reduce((sum, i) => sum + ((i.stock || 0) * (i.precio || 0)), 0).toFixed(2)}
            </p>
          </div>
          <div className="glass rounded-xl p-4">
            <p className="text-sm text-gray-400">Almacenes</p>
            <p className="text-2xl font-bold text-neon-cyan">
              {selectedWarehouse === 'all' ? safeWarehouses.length : 1}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
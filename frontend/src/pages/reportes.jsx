'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { itemService, warehouseService, topeService, reporteService } from '../services/api';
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
  FiFileText, FiPackage, FiEye, FiCalendar,
  FiShield, FiAlertTriangle, FiSettings, FiUser, FiX,
  FiEdit2, FiTrash2, FiRefreshCw, FiMaximize2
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

  // ✅ Kardex diario
  const [fechaKardex, setFechaKardex] = useState(new Date().toISOString().split('T')[0]);
  const [kardex, setKardex] = useState(null);
  const [loadingKardex, setLoadingKardex] = useState(false);
  const [showKardexModal, setShowKardexModal] = useState(false);   // ✅ NUEVO

  // ✅ Categoría DIARIO
  const [fechaDesde, setFechaDesde] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
  });
  const [fechaHasta, setFechaHasta] = useState(new Date().toISOString().split('T')[0]);
  const [diario, setDiario] = useState(null);
  const [loadingDiario, setLoadingDiario] = useState(false);
  const [showDiarioModal, setShowDiarioModal] = useState(false);   // ✅ NUEVO

  // ✅ Reporte Diario por Supervisor
  const [fechaSupervisor, setFechaSupervisor] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [reporteSup, setReporteSup] = useState(null);
  const [loadingSup, setLoadingSup] = useState(false);

  // ✅ Gestión de topes
  const [showTopesModal, setShowTopesModal] = useState(false);
  const [topes, setTopes] = useState([]);
  const [loadingTopes, setLoadingTopes] = useState(false);
  const [topeForm, setTopeForm] = useState({ supervisor: '', item_id: '', cantidad_max: '' });
  const [editingTopeId, setEditingTopeId] = useState(null);
  const [supervisoresTope, setSupervisoresTope] = useState([]);
  const [savingTope, setSavingTope] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  // ✅ Cerrar modales con ESC
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        if (showKardexModal) setShowKardexModal(false);
        if (showDiarioModal) setShowDiarioModal(false);
        if (showTopesModal) setShowTopesModal(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showKardexModal, showDiarioModal, showTopesModal]);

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
      setShowKardexModal(true);   // ✅ Abrir modal al obtener datos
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

  const imprimirKardex = () => {
    const el = document.getElementById('kardex-modal-print');
    if (!el) return;
    const win = window.open('', '_blank', 'width=1200,height=800');
    win.document.write(`
      <html>
        <head>
          <title>Kardex ${fechaKardex}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #111; }
            h1 { font-size: 18px; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
            th { background: #f3f4f6; }
            .num { text-align: right; }
          </style>
        </head>
        <body>${el.innerHTML}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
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
      setShowDiarioModal(true);   // ✅ Abrir modal al obtener datos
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

  const imprimirDiario = () => {
    const el = document.getElementById('diario-modal-print');
    if (!el) return;
    const win = window.open('', '_blank', 'width=1200,height=800');
    win.document.write(`
      <html>
        <head>
          <title>Categoría DIARIO ${fechaDesde} - ${fechaHasta}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #111; }
            h1 { font-size: 18px; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
            th { background: #f3f4f6; }
            .num { text-align: right; }
          </style>
        </head>
        <body>${el.innerHTML}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  // ========================================================
  // ✅ REPORTE DIARIO POR SUPERVISOR
  // ========================================================
  const fetchReporteSupervisor = async () => {
    try {
      setLoadingSup(true);
      const res = await reporteService.diarioSupervisor({ fecha: fechaSupervisor });
      setReporteSup(res.data);
    } catch (e) {
      console.error('Error reporte supervisor:', e);
      toast.error('Error al cargar reporte por supervisor');
    } finally {
      setLoadingSup(false);
    }
  };

  // ========================================================
  // ✅ GESTIÓN DE TOPES
  // ========================================================
  const fetchTopes = async () => {
    try {
      setLoadingTopes(true);
      const [topesRes, supRes] = await Promise.all([
        topeService.getAll({ limit: 500 }),
        topeService.getSupervisores(),
      ]);
      setTopes(topesRes.data.data || []);
      setSupervisoresTope(supRes.data.supervisores || []);
    } catch (e) {
      toast.error('Error al cargar topes');
    } finally {
      setLoadingTopes(false);
    }
  };

  const openTopesModal = () => {
    setShowTopesModal(true);
    fetchTopes();
  };

  const resetTopeForm = () => {
    setTopeForm({ supervisor: '', item_id: '', cantidad_max: '' });
    setEditingTopeId(null);
  };

  const handleSaveTope = async (e) => {
    e.preventDefault();
    if (!topeForm.supervisor.trim()) return toast.error('Supervisor obligatorio');
    if (!topeForm.item_id) return toast.error('Selecciona un producto');
    if (!topeForm.cantidad_max || Number(topeForm.cantidad_max) <= 0) return toast.error('Cantidad inválida');

    try {
      setSavingTope(true);
      const payload = {
        supervisor: topeForm.supervisor.trim(),
        item_id: parseInt(topeForm.item_id),
        cantidad_max: parseFloat(topeForm.cantidad_max),
        activo: true,
      };
      if (editingTopeId) {
        await topeService.update(editingTopeId, payload);
        toast.success('✅ Tope actualizado');
      } else {
        await topeService.create(payload);
        toast.success('✅ Tope creado');
      }
      resetTopeForm();
      fetchTopes();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al guardar tope');
    } finally {
      setSavingTope(false);
    }
  };

  const handleEditTope = (t) => {
    setTopeForm({
      supervisor: t.supervisor,
      item_id: t.item_id.toString(),
      cantidad_max: t.cantidad_max.toString(),
    });
    setEditingTopeId(t.id);
  };

  const handleDeleteTope = async (t) => {
    const ok = confirm(`¿Eliminar el tope de "${t.supervisor}" para "${t.item_nombre}"?`);
    if (!ok) return;
    try {
      await topeService.delete(t.id);
      toast.success('✅ Tope eliminado');
      fetchTopes();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al eliminar');
    }
  };

  // ========================================================
  // RESTO DE LÓGICA EXISTENTE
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

  const exportSupervisoresExcel = () => {
    try {
      if (!reporteSup || reporteSup.supervisores.length === 0) {
        return toast.error('No hay datos para exportar');
      }

      const rows = [];
      reporteSup.supervisores.forEach(sup => {
        sup.items.forEach(it => {
          rows.push({
            'Fecha': reporteSup.fecha,
            'Supervisor': sup.supervisor,
            'Código': it.item_codigo,
            'Producto': it.item_nombre,
            'Unidad': it.unidad_medida || '',
            'Salida Hoy': it.salida_hoy,
            'Tope': it.tope ?? '—',
            'Porcentaje': it.porcentaje !== null ? `${it.porcentaje}%` : '—',
            'Estado': it.estado,
          });
        });
      });

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Diario Supervisor');
      XLSX.writeFile(wb, `diario_supervisor_${reporteSup.fecha}.xlsx`);
      toast.success('✅ Excel exportado');
    } catch (e) {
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

  // Totales Kardex para el modal
  const kardexTotales = kardex ? {
    ingresos: kardex.items.reduce((s, it) => s + (it.ingresos || 0), 0),
    egresos: kardex.items.reduce((s, it) => s + (it.egresos || 0), 0),
    items: kardex.items.length,
  } : null;

  // Totales Diario para el modal
  const diarioTotales = diario ? {
    inicial: diario.items.reduce((s, it) => s + (it.stock_inicial || 0), 0),
    ingresos: diario.items.reduce((s, it) => s + (it.ingresos || 0), 0),
    egresos: diario.items.reduce((s, it) => s + (it.egresos || 0), 0),
    actual: diario.items.reduce((s, it) => s + (it.stock_actual || 0), 0),
  } : null;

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

      {/* ✅ KARDEX DIARIO - Controles (la tabla se ve en modal) */}
      <div className="glass rounded-2xl p-6 border border-white/5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-white flex items-center gap-2">
              <FiFileText className="w-5 h-5 text-neon-blue" /> Kardex del Día
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              Vista previa en modal grande con descripción completa del producto
            </p>
          </div>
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
              <FiMaximize2 className="w-4 h-4" /> {loadingKardex ? 'Cargando...' : 'Vista previa'}
            </button>
            <button
              onClick={descargarKardex}
              className="btn-glass text-white flex items-center gap-2 px-3 py-2"
            >
              <FiDownload className="w-4 h-4" /> Excel
            </button>
          </div>
        </div>
      </div>

      {/* ✅ CATEGORÍA DIARIO - Controles (la tabla se ve en modal) */}
      <div className="glass rounded-2xl p-6 border border-white/5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-white flex items-center gap-2">
              <FiPackage className="w-5 h-5 text-neon-blue" /> Categoría DIARIO
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              Vista previa en modal grande con descripción completa del producto
            </p>
          </div>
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
              <FiMaximize2 className="w-4 h-4" /> {loadingDiario ? 'Cargando...' : 'Vista previa'}
            </button>
            <button
              onClick={descargarDiario}
              className="btn-glass text-white flex items-center gap-2 px-3 py-2"
            >
              <FiDownload className="w-4 h-4" /> Excel
            </button>
          </div>
        </div>
      </div>

      {/* ✅ REPORTE DIARIO POR SUPERVISOR (igual que Paso 5) */}
      <div className="glass rounded-2xl p-6 border border-white/5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <FiShield className="w-5 h-5 text-neon-cyan" /> Reporte Diario por Supervisor
          </h2>
          <div className="flex gap-2 flex-wrap items-center">
            <input
              type="date"
              value={fechaSupervisor}
              onChange={(e) => setFechaSupervisor(e.target.value)}
              className="input-glass text-sm"
            />
            <button
              onClick={fetchReporteSupervisor}
              disabled={loadingSup}
              className="btn-neon text-white flex items-center gap-2 px-3 py-2"
            >
              <FiEye className="w-4 h-4" /> {loadingSup ? 'Cargando...' : 'Ver'}
            </button>
            <button
              onClick={exportSupervisoresExcel}
              className="btn-glass text-white flex items-center gap-2 px-3 py-2"
            >
              <FiDownload className="w-4 h-4" /> Excel
            </button>
            <button
              onClick={openTopesModal}
              className="btn-glass text-white flex items-center gap-2 px-3 py-2"
            >
              <FiSettings className="w-4 h-4" /> Topes
            </button>
          </div>
        </div>

        {reporteSup && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="glass rounded-xl p-3">
                <p className="text-xs text-gray-400">Supervisores activos</p>
                <p className="text-2xl font-bold text-neon-blue">{reporteSup.supervisores.length}</p>
              </div>
              <div className="glass rounded-xl p-3">
                <p className="text-xs text-gray-400">Total alertas</p>
                <p className="text-2xl font-bold text-yellow-400">{reporteSup.total_alertas}</p>
              </div>
              <div className="glass rounded-xl p-3">
                <p className="text-xs text-gray-400">Excedidos</p>
                <p className="text-2xl font-bold text-neon-pink">{reporteSup.alertas_criticas}</p>
              </div>
              <div className="glass rounded-xl p-3">
                <p className="text-xs text-gray-400">Fecha</p>
                <p className="text-sm font-bold text-white">{reporteSup.fecha}</p>
              </div>
            </div>

            {reporteSup.alertas_criticas > 0 && (
              <div className="bg-red-500/10 border border-red-500/40 rounded-xl p-3 flex items-center gap-2">
                <FiAlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
                <p className="text-sm text-red-300">
                  <strong>{reporteSup.alertas_criticas}</strong> producto(s) superaron el tope diario. Revisar con el supervisor.
                </p>
              </div>
            )}

            {reporteSup.supervisores.length === 0 ? (
              <p className="text-center text-gray-500 text-sm py-6">
                No hay salidas con supervisor registradas para esta fecha
              </p>
            ) : (
              reporteSup.supervisores.map((sup) => (
                <div key={sup.supervisor} className="glass rounded-xl p-4 border border-white/10">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <h3 className="text-white font-semibold flex items-center gap-2">
                        <FiUser className="w-4 h-4 text-neon-cyan" /> {sup.supervisor}
                      </h3>
                      <p className="text-xs text-gray-400 mt-1">
                        {sup.total_items} producto(s) · {sup.total_salidas} und total
                      </p>
                    </div>
                    <div className="flex gap-2 text-xs">
                      {sup.alertas_excedido > 0 && (
                        <span className="px-2 py-1 rounded-full bg-red-500/20 text-red-300">
                          🔴 {sup.alertas_excedido} excedido(s)
                        </span>
                      )}
                      {sup.alertas_cerca > 0 && (
                        <span className="px-2 py-1 rounded-full bg-yellow-500/20 text-yellow-300">
                          🟡 {sup.alertas_cerca} cerca
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-gray-400 border-b border-white/10">
                          <th className="text-left py-2 px-2">Producto</th>
                          <th className="text-right py-2 px-2">Salida Hoy</th>
                          <th className="text-right py-2 px-2">Tope</th>
                          <th className="text-right py-2 px-2">%</th>
                          <th className="text-center py-2 px-2">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sup.items.map((it) => {
                          const estadoColor =
                            it.estado === 'EXCEDIDO' ? 'text-red-400' :
                            it.estado === 'CERCA' ? 'text-yellow-400' :
                            it.estado === 'SIN_TOPE' ? 'text-gray-500' :
                            'text-neon-green';
                          const barraColor =
                            it.estado === 'EXCEDIDO' ? 'bg-red-500' :
                            it.estado === 'CERCA' ? 'bg-yellow-500' :
                            'bg-neon-green';
                          return (
                            <tr key={it.item_id} className="border-b border-white/5">
                              <td className="py-2 px-2">
                                <p className="text-white font-medium truncate max-w-[260px]">{it.item_nombre}</p>
                                <p className="text-gray-500 text-[10px]">{it.item_codigo}</p>
                              </td>
                              <td className="text-right text-white font-bold py-2 px-2">
                                {it.salida_hoy} {it.unidad_medida || ''}
                              </td>
                              <td className="text-right text-gray-300 py-2 px-2">
                                {it.tope ?? '—'}
                              </td>
                              <td className="text-right py-2 px-2">
                                {it.porcentaje !== null ? (
                                  <div className="flex flex-col items-end">
                                    <span className={`font-semibold ${estadoColor}`}>{it.porcentaje}%</span>
                                    <div className="w-16 h-1 bg-white/10 rounded-full mt-1 overflow-hidden">
                                      <div
                                        className={`h-full ${barraColor}`}
                                        style={{ width: `${Math.min(it.porcentaje, 100)}%` }}
                                      />
                                    </div>
                                  </div>
                                ) : '—'}
                              </td>
                              <td className="text-center py-2 px-2">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${estadoColor} bg-white/5`}>
                                  {it.estado === 'EXCEDIDO' && '🔴 EXCEDIDO'}
                                  {it.estado === 'CERCA' && '🟡 CERCA'}
                                  {it.estado === 'OK' && '🟢 OK'}
                                  {it.estado === 'SIN_TOPE' && '⚪ SIN TOPE'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {!reporteSup && !loadingSup && (
          <p className="text-center text-gray-500 text-sm py-6">
            Selecciona una fecha y haz clic en "Ver" para consultar el reporte
          </p>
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

      {/* ======================================================== */}
      {/* ✅ MODAL GRANDE: KARDEX DEL DÍA */}
      {/* ======================================================== */}
      {showKardexModal && kardex && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-2 md:p-6"
          onClick={() => setShowKardexModal(false)}
        >
          <div
            className="glass rounded-2xl w-full max-w-7xl border border-white/10 max-h-[95vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header del modal */}
            <div className="flex justify-between items-center p-4 md:p-5 border-b border-white/10 flex-shrink-0">
              <div>
                <h2 className="text-xl md:text-2xl font-semibold text-white flex items-center gap-2">
                  <FiFileText className="w-6 h-6 text-neon-blue" /> Kardex del Día
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Fecha: <span className="text-white font-medium">{fechaKardex}</span> ·
                  Movimientos totales: <span className="text-neon-green font-bold">{kardex.total_movimientos}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={descargarKardex}
                  className="btn-glass text-white flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <FiDownload className="w-4 h-4" /> Excel
                </button>
                <button
                  onClick={imprimirKardex}
                  className="btn-glass text-white flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <FiPrinter className="w-4 h-4" /> Imprimir
                </button>
                <button
                  onClick={() => setShowKardexModal(false)}
                  className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
                  title="Cerrar (Esc)"
                >
                  <FiX className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Resumen rápido */}
            {kardexTotales && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 border-b border-white/10 flex-shrink-0">
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Productos con movimiento</p>
                  <p className="text-lg font-bold text-neon-blue">{kardexTotales.items}</p>
                </div>
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Ingresos totales</p>
                  <p className="text-lg font-bold text-neon-green">+{kardexTotales.ingresos}</p>
                </div>
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Egresos totales</p>
                  <p className="text-lg font-bold text-neon-pink">-{kardexTotales.egresos}</p>
                </div>
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Neto</p>
                  <p className={`text-lg font-bold ${(kardexTotales.ingresos - kardexTotales.egresos) >= 0 ? 'text-neon-green' : 'text-neon-pink'}`}>
                    {(kardexTotales.ingresos - kardexTotales.egresos) >= 0 ? '+' : ''}
                    {kardexTotales.ingresos - kardexTotales.egresos}
                  </p>
                </div>
              </div>
            )}

            {/* Tabla con scroll */}
            <div className="flex-1 overflow-auto p-4">
              {kardex.items.length === 0 ? (
                <div className="text-center py-16">
                  <FiFileText className="w-16 h-16 text-gray-600 mx-auto mb-3" />
                  <p className="text-gray-400 text-sm">Sin movimientos este día</p>
                </div>
              ) : (
                <div id="kardex-modal-print">
                  <h1 style={{ display: 'none' }}>Kardex del Día {fechaKardex}</h1>
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-black/90 backdrop-blur">
                      <tr className="text-gray-300 border-b-2 border-neon-blue/40">
                        <th className="text-left py-3 px-3">Código</th>
                        <th className="text-left py-3 px-3">Producto (descripción completa)</th>
                        <th className="text-right py-3 px-3 text-neon-green">Ingresos</th>
                        <th className="text-right py-3 px-3 text-neon-pink">Egresos</th>
                        <th className="text-right py-3 px-3">Stock Actual</th>
                        <th className="text-center py-3 px-3">Unidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kardex.items.map(it => (
                        <tr key={it.item_id} className="border-b border-white/5 hover:bg-white/5">
                          <td className="py-3 px-3 text-gray-400 font-mono text-xs whitespace-nowrap align-top">
                            {it.codigo}
                          </td>
                          <td className="py-3 px-3 text-white font-medium align-top">
                            <div className="whitespace-normal break-words min-w-[300px]">
                              {it.nombre}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right text-neon-green font-bold whitespace-nowrap align-top">
                            {it.ingresos > 0 ? `+${it.ingresos}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right text-neon-pink font-bold whitespace-nowrap align-top">
                            {it.egresos > 0 ? `-${it.egresos}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right text-white font-bold whitespace-nowrap align-top">
                            {it.stock_actual}
                          </td>
                          <td className="py-3 px-3 text-center text-gray-400 text-xs whitespace-nowrap align-top">
                            {it.unidad || 'und'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-white/10 flex justify-end flex-shrink-0">
              <button
                onClick={() => setShowKardexModal(false)}
                className="px-4 py-2 rounded-lg glass text-gray-300 hover:text-white text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ✅ MODAL GRANDE: CATEGORÍA DIARIO */}
      {/* ======================================================== */}
      {showDiarioModal && diario && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-2 md:p-6"
          onClick={() => setShowDiarioModal(false)}
        >
          <div
            className="glass rounded-2xl w-full max-w-7xl border border-white/10 max-h-[95vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header del modal */}
            <div className="flex justify-between items-center p-4 md:p-5 border-b border-white/10 flex-shrink-0">
              <div>
                <h2 className="text-xl md:text-2xl font-semibold text-white flex items-center gap-2">
                  <FiPackage className="w-6 h-6 text-neon-blue" /> Categoría DIARIO
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Rango: <span className="text-white font-medium">{fechaDesde}</span> →
                  <span className="text-white font-medium"> {fechaHasta}</span> ·
                  Productos: <span className="text-neon-green font-bold">{diario.items.length}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={descargarDiario}
                  className="btn-glass text-white flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <FiDownload className="w-4 h-4" /> Excel
                </button>
                <button
                  onClick={imprimirDiario}
                  className="btn-glass text-white flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <FiPrinter className="w-4 h-4" /> Imprimir
                </button>
                <button
                  onClick={() => setShowDiarioModal(false)}
                  className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
                  title="Cerrar (Esc)"
                >
                  <FiX className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Resumen rápido */}
            {diarioTotales && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 border-b border-white/10 flex-shrink-0">
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Stock inicial</p>
                  <p className="text-lg font-bold text-gray-300">{diarioTotales.inicial}</p>
                </div>
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Ingresos</p>
                  <p className="text-lg font-bold text-neon-green">+{diarioTotales.ingresos}</p>
                </div>
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Egresos</p>
                  <p className="text-lg font-bold text-neon-pink">-{diarioTotales.egresos}</p>
                </div>
                <div className="glass rounded-lg p-3">
                  <p className="text-xs text-gray-400">Stock actual</p>
                  <p className="text-lg font-bold text-white">{diarioTotales.actual}</p>
                </div>
              </div>
            )}

            {/* Tabla con scroll */}
            <div className="flex-1 overflow-auto p-4">
              {diario.items.length === 0 ? (
                <div className="text-center py-16">
                  <FiPackage className="w-16 h-16 text-gray-600 mx-auto mb-3" />
                  <p className="text-gray-400 text-sm">Sin movimientos en el rango</p>
                </div>
              ) : (
                <div id="diario-modal-print">
                  <h1 style={{ display: 'none' }}>Categoría DIARIO {fechaDesde} - {fechaHasta}</h1>
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-black/90 backdrop-blur">
                      <tr className="text-gray-300 border-b-2 border-neon-blue/40">
                        <th className="text-left py-3 px-3">Código</th>
                        <th className="text-left py-3 px-3">Producto (descripción completa)</th>
                        <th className="text-right py-3 px-3">Stock Inicial</th>
                        <th className="text-right py-3 px-3 text-neon-green">Ingresos</th>
                        <th className="text-right py-3 px-3 text-neon-pink">Egresos</th>
                        <th className="text-right py-3 px-3">Stock Actual</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diario.items.map(it => (
                        <tr key={it.item_id} className="border-b border-white/5 hover:bg-white/5">
                          <td className="py-3 px-3 text-gray-400 font-mono text-xs whitespace-nowrap align-top">
                            {it.codigo}
                          </td>
                          <td className="py-3 px-3 text-white font-medium align-top">
                            <div className="whitespace-normal break-words min-w-[300px]">
                              {it.nombre}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right text-gray-300 whitespace-nowrap align-top">
                            {it.stock_inicial}
                          </td>
                          <td className="py-3 px-3 text-right text-neon-green font-bold whitespace-nowrap align-top">
                            {it.ingresos > 0 ? `+${it.ingresos}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right text-neon-pink font-bold whitespace-nowrap align-top">
                            {it.egresos > 0 ? `-${it.egresos}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right text-white font-bold whitespace-nowrap align-top">
                            {it.stock_actual}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-white/10 flex justify-end flex-shrink-0">
              <button
                onClick={() => setShowDiarioModal(false)}
                className="px-4 py-2 rounded-lg glass text-gray-300 hover:text-white text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ✅ MODAL DE CONFIGURACIÓN DE TOPES (Paso 5) */}
      {/* ======================================================== */}
      {showTopesModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass rounded-2xl w-full max-w-4xl p-6 border border-white/10 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                <FiSettings className="w-5 h-5 text-neon-blue" /> Configurar Topes por Supervisor
              </h2>
              <button
                onClick={() => { setShowTopesModal(false); resetTopeForm(); }}
                className="p-2 rounded-lg text-gray-400 hover:text-white"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleSaveTope} className="glass rounded-xl p-4 mb-4 border border-white/10">
              <p className="text-sm text-gray-300 mb-3 font-medium">
                {editingTopeId ? 'Editar tope' : 'Agregar nuevo tope'}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Supervisor *</label>
                  <input
                    type="text"
                    list="supervisores-tope-list"
                    value={topeForm.supervisor}
                    onChange={(e) => setTopeForm({ ...topeForm, supervisor: e.target.value })}
                    className="input-glass w-full text-sm"
                    placeholder="Angelo Paredes..."
                    required
                  />
                  <datalist id="supervisores-tope-list">
                    {supervisoresTope.map((s, i) => <option key={i} value={s} />)}
                  </datalist>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">Producto *</label>
                  <select
                    value={topeForm.item_id}
                    onChange={(e) => setTopeForm({ ...topeForm, item_id: e.target.value })}
                    className="input-glass w-full text-sm"
                    required
                  >
                    <option value="">— Seleccionar producto —</option>
                    {safeItems.map(it => (
                      <option key={it.id} value={it.id}>
                        {it.codigo} · {it.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Tope diario *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={topeForm.cantidad_max}
                    onChange={(e) => setTopeForm({ ...topeForm, cantidad_max: e.target.value })}
                    className="input-glass w-full text-sm"
                    placeholder="Ej: 50"
                    required
                  />
                </div>
              </div>

              <div className="flex gap-2 mt-3">
                {editingTopeId && (
                  <button
                    type="button"
                    onClick={resetTopeForm}
                    className="px-4 py-2 rounded-lg glass text-gray-300 hover:text-white text-sm"
                  >
                    Cancelar edición
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingTope}
                  className={`px-4 py-2 rounded-lg text-white text-sm font-medium flex items-center gap-2 ${savingTope ? 'bg-gray-700 opacity-50 cursor-not-allowed' : 'btn-neon'}`}
                >
                  {savingTope ? (
                    <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>Guardando...</>
                  ) : (
                    <>{editingTopeId ? 'Actualizar Tope' : 'Crear Tope'}</>
                  )}
                </button>
              </div>
            </form>

            {/* Lista de topes */}
            <div className="glass rounded-xl p-4 border border-white/10">
              <div className="flex justify-between items-center mb-3">
                <p className="text-sm text-gray-300 font-medium">
                  Topes configurados ({topes.length})
                </p>
                <button
                  onClick={fetchTopes}
                  className="p-1.5 rounded-lg glass text-gray-400 hover:text-white"
                  title="Refrescar"
                >
                  <FiRefreshCw className="w-4 h-4" />
                </button>
              </div>

              {loadingTopes ? (
                <p className="text-center text-gray-500 text-sm py-4">Cargando...</p>
              ) : topes.length === 0 ? (
                <p className="text-center text-gray-500 text-sm py-6">
                  No hay topes configurados. Crea el primero arriba.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-black/80">
                      <tr className="text-gray-400 border-b border-white/10">
                        <th className="text-left py-2 px-2">Supervisor</th>
                        <th className="text-left py-2 px-2">Producto</th>
                        <th className="text-right py-2 px-2">Tope diario</th>
                        <th className="text-center py-2 px-2">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topes.map(t => (
                        <tr key={t.id} className="border-b border-white/5 hover:bg-white/5">
                          <td className="py-2 px-2 text-neon-cyan font-medium">{t.supervisor}</td>
                          <td className="py-2 px-2">
                            <p className="text-white truncate max-w-[240px]">{t.item_nombre}</p>
                            <p className="text-gray-500 text-[10px]">{t.item_codigo}</p>
                          </td>
                          <td className="py-2 px-2 text-right text-white font-bold">
                            {t.cantidad_max} {t.unidad_medida || ''}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <div className="flex justify-center gap-1">
                              <button
                                onClick={() => handleEditTope(t)}
                                className="p-1.5 rounded-lg text-blue-400 hover:bg-blue-500/20"
                                title="Editar"
                              >
                                <FiEdit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteTope(t)}
                                className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20"
                                title="Eliminar"
                              >
                                <FiTrash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
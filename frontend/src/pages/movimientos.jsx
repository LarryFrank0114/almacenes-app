'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { itemService, warehouseService, movimientoService, cuadrillaService } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  FiPlus, FiMinus, FiPackage, FiClock, FiTrash2, FiX,
  FiCalendar, FiFileText, FiTruck, FiUser, FiChevronLeft,
  FiChevronRight, FiRefreshCw, FiSearch, FiEye, FiDownload,
  FiEdit2, FiShield
} from 'react-icons/fi';

const PAGE_SIZE = 20;

// ✅ Helper: fecha local en formato YYYY-MM-DD
const getLocalDate = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// ============================================
// ✅ COMPONENTE AUTOCOMPLETE REUTILIZABLE
// ============================================
function AutocompleteInput({
  value,
  onChange,
  onSelect,
  fetchSuggestions,
  placeholder,
  icon: Icon,
  label,
  required = false,
  disabled = false,
  helpText = null,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [showList, setShowList] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);

  // Cerrar al hacer click fuera
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setShowList(false);
        setHighlightIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounce de búsqueda
  const handleInputChange = (val) => {
    onChange(val);
    setHighlightIdx(-1);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!val || val.trim().length < 1) {
      setSuggestions([]);
      setShowList(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      try {
        setLoading(true);
        const items = await fetchSuggestions(val.trim());
        setSuggestions(items || []);
        setShowList(true);
      } catch (e) {
        console.error('Error autocomplete:', e);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 250);
  };

  const handleSelect = (item) => {
    onChange(item.valor);
    if (onSelect) onSelect(item);
    setShowList(false);
    setSuggestions([]);
    setHighlightIdx(-1);
  };

  const handleKeyDown = (e) => {
    if (!showList || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx(prev => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx(prev => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && highlightIdx >= 0) {
      e.preventDefault();
      handleSelect(suggestions[highlightIdx]);
    } else if (e.key === 'Escape') {
      setShowList(false);
      setHighlightIdx(-1);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      {label && (
        <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1">
          {Icon && <Icon className="w-3 h-3" />} {label}
          {required && <span className="text-neon-pink">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (suggestions.length > 0) setShowList(true); }}
          placeholder={placeholder}
          className="input-glass w-full"
          required={required}
          disabled={disabled}
          autoComplete="off"
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-3.5 h-3.5 border-2 border-neon-blue border-t-transparent rounded-full animate-spin"></div>
          </div>
        )}
      </div>

      {showList && suggestions.length > 0 && (
        <div className="absolute z-50 w-full mt-1 glass rounded-xl border border-white/10 max-h-56 overflow-y-auto shadow-2xl">
          {suggestions.map((s, idx) => (
            <button
              key={`${s.valor}-${idx}`}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); handleSelect(s); }}
              onMouseEnter={() => setHighlightIdx(idx)}
              className={`w-full text-left px-3 py-2 border-b border-white/5 last:border-b-0 transition-colors ${
                idx === highlightIdx ? 'bg-neon-blue/20' : 'hover:bg-white/10'
              }`}
            >
              <p className="text-sm text-white font-medium truncate">{s.valor}</p>
              {(s.supervisor || s.categoria_red) && (
                <p className="text-[10px] text-gray-400 truncate">
                  {s.categoria_red && <span className="text-neon-blue">{s.categoria_red}</span>}
                  {s.categoria_red && s.supervisor && ' · '}
                  {s.supervisor && <span>Sup: {s.supervisor}</span>}
                  {s.codigo_frente && <span> · {s.codigo_frente}</span>}
                </p>
              )}
            </button>
          ))}
        </div>
      )}

      {helpText && (
        <p className="text-[10px] text-gray-500 mt-1">{helpText}</p>
      )}
    </div>
  );
}

// ============================================
// COMPONENTE PRINCIPAL
// ============================================
export default function Movimientos() {
  const { t } = useTranslation();
  const { isAdmin, user } = useAuth();

  const [items, setItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [formData, setFormData] = useState({
    tipo: 'entrada',
    fecha: getLocalDate(),
    numero_documento: '',
    proveedor: '',
    destino: '',
    supervisor: '',
    observacion: '',
  });

  const [detalles, setDetalles] = useState([]);
  const [currentItem, setCurrentItem] = useState({
    item_id: '',
    cantidad: '',
    search: '',
  });

  const [filtros, setFiltros] = useState({
    tipo: '',
    fecha_desde: '',
    fecha_hasta: '',
    search: '',
  });

  const [movimientos, setMovimientos] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedMovimiento, setSelectedMovimiento] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState(null);
  const [editDetalles, setEditDetalles] = useState([]);
  const [editCurrentItem, setEditCurrentItem] = useState({ item_id: '', cantidad: '', search: '' });

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    fetchMovimientos();
  }, [currentPage, filtros]);

  const fetchInitialData = async () => {
    try {
      const [itemsRes, warehousesRes] = await Promise.all([
        itemService.getAll({ limit: 5000 }),
        warehouseService.getAll()
      ]);
      const itemsData = Array.isArray(itemsRes.data) ? itemsRes.data : (itemsRes.data?.data || []);
      setItems(itemsData);
    } catch (error) {
      console.error('Error al cargar datos:', error);
      toast.error('Error al cargar datos');
    } finally {
      setLoading(false);
    }
  };

  const fetchMovimientos = useCallback(async () => {
    try {
      const params = { skip: (currentPage - 1) * PAGE_SIZE, limit: PAGE_SIZE };
      if (filtros.tipo) params.tipo = filtros.tipo;
      if (filtros.fecha_desde) params.fecha_desde = filtros.fecha_desde;
      if (filtros.fecha_hasta) params.fecha_hasta = filtros.fecha_hasta;
      if (filtros.search) params.search = filtros.search;

      const res = await movimientoService.getAll(params);
      setMovimientos(res.data.data || []);
      setTotalItems(res.data.total || 0);
      setTotalPages(res.data.pages || 1);
    } catch (error) {
      console.error('Error al cargar movimientos:', error);
    }
  }, [currentPage, filtros]);

  // ============================================
  // ✅ LISTAS HISTÓRICAS (fallback)
  // ============================================
  const supervisoresHistoricos = useMemo(() => {
    const set = new Set();
    movimientos.forEach(m => {
      if (m.supervisor && m.supervisor.trim()) set.add(m.supervisor.trim());
    });
    return Array.from(set).sort();
  }, [movimientos]);

  const capatacesHistoricos = useMemo(() => {
    const set = new Set();
    movimientos.forEach(m => {
      if (m.destino && m.destino.trim()) set.add(m.destino.trim());
    });
    return Array.from(set).sort();
  }, [movimientos]);

  // ============================================
  // ✅ FETCHERS PARA AUTOCOMPLETE (Catálogo + Historial)
  // ============================================
  const fetchCapataces = useCallback(async (q) => {
    const query = (q || '').trim().toLowerCase();
    const results = [];
    const seen = new Set();

    // 1) Catálogo de cuadrillas
    try {
      const res = await cuadrillaService.autocomplete({ q, campo: 'capataz', limit: 20 });
      (res.data?.items || []).forEach(it => {
        const key = (it.valor || '').toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          results.push(it);
        }
      });
    } catch (e) {
      console.warn('Catálogo de cuadrillas no disponible, usando historial:', e?.response?.status);
    }

    // 2) Fallback: historial de movimientos
    capatacesHistoricos.forEach(cap => {
      const key = cap.toLowerCase();
      if (seen.has(key)) return;
      if (!query || key.includes(query)) {
        seen.add(key);
        results.push({ valor: cap, supervisor: null, categoria_red: null, codigo_frente: null });
      }
    });

    return results.slice(0, 20);
  }, [capatacesHistoricos]);

  const fetchSupervisores = useCallback(async (q) => {
    const query = (q || '').trim().toLowerCase();
    const results = [];
    const seen = new Set();

    // 1) Catálogo de cuadrillas
    try {
      const res = await cuadrillaService.autocomplete({ q, campo: 'supervisor', limit: 20 });
      (res.data?.items || []).forEach(it => {
        const key = (it.valor || '').toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          results.push(it);
        }
      });
    } catch (e) {
      console.warn('Catálogo de cuadrillas no disponible, usando historial:', e?.response?.status);
    }

    // 2) Fallback: historial de movimientos
    supervisoresHistoricos.forEach(sup => {
      const key = sup.toLowerCase();
      if (seen.has(key)) return;
      if (!query || key.includes(query)) {
        seen.add(key);
        results.push({ valor: sup, supervisor: null, categoria_red: null, codigo_frente: null });
      }
    });

    return results.slice(0, 20);
  }, [supervisoresHistoricos]);

  // ============================================
  // ✅ AUTO-RELLENO: al elegir capataz, sugiere su supervisor
  // ============================================
  const handleCapatazSelect = (item) => {
    if (item?.supervisor && !formData.supervisor?.trim()) {
      setFormData(prev => ({ ...prev, supervisor: item.supervisor }));
      toast.success(`Supervisor autocompletado: ${item.supervisor}`, { duration: 2000 });
    }
  };

  const handleEditCapatazSelect = (item) => {
    if (item?.supervisor && !editFormData?.supervisor?.trim()) {
      setEditFormData(prev => ({ ...prev, supervisor: item.supervisor }));
      toast.success(`Supervisor autocompletado: ${item.supervisor}`, { duration: 2000 });
    }
  };

  // ============================================
  // EXPORTAR A EXCEL
  // ============================================
  const exportToExcel = async () => {
    try {
      toast.loading('Generando Excel...', { id: 'excel-toast' });
      const params = { skip: 0, limit: 10000 };
      if (filtros.tipo) params.tipo = filtros.tipo;
      if (filtros.fecha_desde) params.fecha_desde = filtros.fecha_desde;
      if (filtros.fecha_hasta) params.fecha_hasta = filtros.fecha_hasta;
      if (filtros.search) params.search = filtros.search;

      const res = await movimientoService.getAll(params);
      const allMovimientos = res.data.data || [];

      if (allMovimientos.length === 0) {
        toast.error('No hay movimientos para exportar', { id: 'excel-toast' });
        return;
      }

      const rows = [];
      allMovimientos.forEach(mov => {
        (mov.detalles || []).forEach(det => {
          rows.push({
            'ID Movimiento': mov.id,
            'Tipo': mov.tipo === 'entrada' ? 'Entrada' : 'Salida',
            'Fecha': mov.fecha,
            'N° Documento': mov.numero_documento || '—',
            'Proveedor': mov.proveedor || '—',
            'Destino (Capataz)': mov.destino || '—',
            'Supervisor (Jefe de Frente)': mov.supervisor || '—',
            'Observación': mov.observacion || '—',
            'Usuario': mov.usuario_email || '—',
            'Código Producto': det.item_codigo || '—',
            'Producto': det.item_nombre || `ID ${det.item_id}`,
            'Cantidad': det.cantidad,
            'Stock Anterior': det.stock_anterior,
            'Stock Nuevo': det.stock_nuevo,
          });
        });
      });

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
      XLSX.writeFile(wb, `movimientos_${getLocalDate()}.xlsx`);
      toast.success(`✅ Excel generado con ${allMovimientos.length} movimientos`, { id: 'excel-toast' });
    } catch (error) {
      toast.error('❌ Error al generar Excel', { id: 'excel-toast' });
    }
  };

  // ============================================
  // CREAR MOVIMIENTO
  // ============================================
  const handleAddDetalle = () => {
    if (!currentItem.item_id) return toast.error('Selecciona un producto');
    if (!currentItem.cantidad || Number(currentItem.cantidad) <= 0) return toast.error('Cantidad inválida');
    if (detalles.some(d => d.item_id === parseInt(currentItem.item_id))) return toast.error('Producto ya agregado');

    const item = items.find(i => i.id === parseInt(currentItem.item_id));
    if (!item) return;

    if (formData.tipo === 'salida' && item.stock < Number(currentItem.cantidad)) {
      return toast.error(`Stock insuficiente. Disponible: ${item.stock}`);
    }

    setDetalles([...detalles, {
      item_id: parseInt(currentItem.item_id),
      item_nombre: item.nombre,
      item_codigo: item.codigo,
      cantidad: parseFloat(currentItem.cantidad),
      stock_actual: item.stock,
      unidad_medida: item.unidad_medida || 'und'
    }]);
    setCurrentItem({ item_id: '', cantidad: '', search: '' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin()) return toast.error('Solo administradores');
    if (detalles.length === 0) return toast.error('Agrega al menos un producto');
    if (formData.tipo === 'salida' && !formData.destino?.trim()) {
      return toast.error('Destino (Capataz) obligatorio');
    }

    try {
      setSubmitting(true);
      const payload = {
        ...formData,
        destino: formData.destino?.trim() || null,
        supervisor: formData.supervisor?.trim() || null,
        usuario_email: user?.email || null,
        detalles: detalles.map(d => ({ item_id: d.item_id, cantidad: d.cantidad })),
      };
      await movimientoService.create(payload);
      toast.success('✅ Movimiento registrado');
      setFormData({
        tipo: 'entrada',
        fecha: getLocalDate(),
        numero_documento: '',
        proveedor: '',
        destino: '',
        supervisor: '',
        observacion: ''
      });
      setDetalles([]);
      fetchInitialData();
      fetchMovimientos();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al registrar');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // ELIMINAR MOVIMIENTO
  // ============================================
  const handleDeleteMovimiento = async () => {
    if (!selectedMovimiento) return;
    if (!isAdmin()) {
      toast.error('Solo administradores pueden eliminar movimientos');
      return;
    }
    const confirmado = confirm(
      `¿Eliminar el movimiento #${selectedMovimiento.id}?\n\n` +
      `Esto revertirá el stock de ${selectedMovimiento.detalles?.length || 0} producto(s) y no se puede deshacer.`
    );
    if (!confirmado) return;

    try {
      setDeleting(true);
      await movimientoService.delete(selectedMovimiento.id);
      toast.success('✅ Movimiento eliminado y stock revertido');
      setShowDetailModal(false);
      setSelectedMovimiento(null);
      fetchInitialData();
      fetchMovimientos();
    } catch (error) {
      console.error('Error al eliminar:', error);
      toast.error(error.response?.data?.detail || '❌ Error al eliminar movimiento');
    } finally {
      setDeleting(false);
    }
  };

  // ============================================
  // EDITAR MOVIMIENTO
  // ============================================
  const handleEditClick = () => {
    if (!selectedMovimiento) return;

    setEditFormData({
      tipo: selectedMovimiento.tipo,
      fecha: selectedMovimiento.fecha,
      numero_documento: selectedMovimiento.numero_documento || '',
      proveedor: selectedMovimiento.proveedor || '',
      destino: selectedMovimiento.destino || '',
      supervisor: selectedMovimiento.supervisor || '',
      observacion: selectedMovimiento.observacion || '',
    });

    setEditDetalles(selectedMovimiento.detalles.map(d => ({
      item_id: d.item_id,
      item_nombre: d.item_nombre,
      item_codigo: d.item_codigo,
      cantidad: d.cantidad,
      stock_actual: d.stock_nuevo,
      unidad_medida: items.find(i => i.id === d.item_id)?.unidad_medida || 'und'
    })));

    setShowDetailModal(false);
    setIsEditing(true);
  };

  const handleAddEditDetalle = () => {
    if (!editCurrentItem.item_id) return toast.error('Selecciona un producto');
    if (!editCurrentItem.cantidad || Number(editCurrentItem.cantidad) <= 0) return toast.error('Cantidad inválida');
    if (editDetalles.some(d => d.item_id === parseInt(editCurrentItem.item_id))) return toast.error('Producto ya agregado');

    const item = items.find(i => i.id === parseInt(editCurrentItem.item_id));
    if (!item) return;

    setEditDetalles([...editDetalles, {
      item_id: parseInt(editCurrentItem.item_id),
      item_nombre: item.nombre,
      item_codigo: item.codigo,
      cantidad: parseFloat(editCurrentItem.cantidad),
      stock_actual: item.stock,
      unidad_medida: item.unidad_medida || 'und'
    }]);
    setEditCurrentItem({ item_id: '', cantidad: '', search: '' });
  };

  const handleEditDetalleCantidadChange = (item_id, value) => {
    const val = value === '' ? 0 : parseFloat(value);
    if (isNaN(val) || val < 0) return;
    setEditDetalles(editDetalles.map(x =>
      x.item_id === item_id ? { ...x, cantidad: val } : x
    ));
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    const detallesActivos = editDetalles.filter(d => Number(d.cantidad) > 0);

    if (detallesActivos.length === 0) {
      const eliminar = confirm(
        `Todos los productos quedaron en cantidad 0.\n\n` +
        `¿Deseas eliminar el movimiento #${selectedMovimiento.id} completo?\n` +
        `Esto revertirá el stock correspondiente.`
      );
      if (eliminar) {
        await handleDeleteMovimiento();
      }
      return;
    }

    const detallesOriginales = selectedMovimiento.detalles || [];
    const detallesCambiaron =
      detallesActivos.length !== detallesOriginales.length ||
      detallesActivos.some(d => {
        const orig = detallesOriginales.find(o => o.item_id === d.item_id);
        return !orig || Number(orig.cantidad) !== Number(d.cantidad);
      });

    if (detallesCambiaron && editFormData.tipo === 'salida') {
      for (const d of detallesActivos) {
        const item = items.find(i => i.id === d.item_id);
        const origDetalle = detallesOriginales.find(o => o.item_id === d.item_id);
        const stockDisponible = origDetalle
          ? Number(item.stock) + Number(origDetalle.cantidad)
          : Number(item.stock);
        if (item && Number(d.cantidad) > stockDisponible) {
          return toast.error(`Stock insuficiente para "${d.item_nombre}". Disponible: ${stockDisponible}`);
        }
      }
    }

    try {
      setSubmitting(true);
      const payload = {
        ...editFormData,
        destino: editFormData.destino?.trim() || null,
        supervisor: editFormData.supervisor?.trim() || null,
        usuario_email: user?.email || null,
        ...(detallesCambiaron && {
          detalles: detallesActivos.map(d => ({ item_id: d.item_id, cantidad: d.cantidad })),
        }),
      };

      await movimientoService.update(selectedMovimiento.id, payload);
      toast.success('✅ Movimiento actualizado correctamente');

      setIsEditing(false);
      setSelectedMovimiento(null);
      fetchInitialData();
      fetchMovimientos();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al actualizar');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // UTILIDADES
  // ============================================
  const goToPage = (page) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
  };

  const getPageNumbers = () => {
    const pages = [];
    let start = Math.max(1, currentPage - 2);
    let end = Math.min(totalPages, start + 4);
    if (end - start + 1 < 5) start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  const filteredItems = items.filter(i => {
    if (!currentItem.search) return false;
    const s = currentItem.search.toLowerCase();
    return i.nombre?.toLowerCase().includes(s) || i.codigo?.toLowerCase().includes(s);
  }).slice(0, 50);

  const selectedItemData = currentItem.item_id ? items.find(i => i.id === parseInt(currentItem.item_id)) : null;

  const filteredEditItems = items.filter(i => {
    if (!editCurrentItem.search) return false;
    const s = editCurrentItem.search.toLowerCase();
    return i.nombre?.toLowerCase().includes(s) || i.codigo?.toLowerCase().includes(s);
  }).slice(0, 50);

  const selectedEditItemData = editCurrentItem.item_id ? items.find(i => i.id === parseInt(editCurrentItem.item_id)) : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-gray-400 animate-pulse">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold neon-text-blue">Movimientos</h1>
        <p className="text-gray-400 mt-1">Registra entradas y salidas con documentos y múltiples productos</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* FORMULARIO DE CREACIÓN */}
        <div className="glass rounded-2xl p-6 border border-white/5">
          <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
            <FiClock className="w-5 h-5 text-neon-blue" /> Registrar Movimiento
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setFormData({ ...formData, tipo: 'entrada' })} className={`py-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all ${formData.tipo === 'entrada' ? 'bg-neon-green/20 text-neon-green border-2 border-neon-green' : 'glass text-gray-400 border-2 border-transparent'}`}>
                <FiPlus className="w-4 h-4" /> Entrada
              </button>
              <button type="button" onClick={() => setFormData({ ...formData, tipo: 'salida' })} className={`py-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all ${formData.tipo === 'salida' ? 'bg-neon-pink/20 text-neon-pink border-2 border-neon-pink' : 'glass text-gray-400 border-2 border-transparent'}`}>
                <FiMinus className="w-4 h-4" /> Salida
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1"><FiCalendar className="w-3 h-3" /> Fecha</label>
                <input type="date" value={formData.fecha} onChange={(e) => setFormData({ ...formData, fecha: e.target.value })} className="input-glass w-full" required />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1"><FiFileText className="w-3 h-3" /> N° Documento</label>
                <input type="text" placeholder="Guía / Vale / Factura" value={formData.numero_documento} onChange={(e) => setFormData({ ...formData, numero_documento: e.target.value })} className="input-glass w-full" />
              </div>
            </div>
            {formData.tipo === 'entrada' && (
              <div>
                <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1"><FiTruck className="w-3 h-3" /> Proveedor</label>
                <input type="text" placeholder="Nombre del proveedor" value={formData.proveedor} onChange={(e) => setFormData({ ...formData, proveedor: e.target.value })} className="input-glass w-full" />
              </div>
            )}
            {formData.tipo === 'salida' && (
              <>
                <AutocompleteInput
                  value={formData.destino}
                  onChange={(val) => setFormData({ ...formData, destino: val })}
                  onSelect={handleCapatazSelect}
                  fetchSuggestions={fetchCapataces}
                  placeholder="Nombre del Capataz"
                  icon={FiTruck}
                  label="Destino (Capataz)"
                  required
                  helpText="💡 Sugerencias del catálogo de cuadrillas e historial. Al elegir, se autocompleta el supervisor."
                />
                <AutocompleteInput
                  value={formData.supervisor}
                  onChange={(val) => setFormData({ ...formData, supervisor: val })}
                  fetchSuggestions={fetchSupervisores}
                  placeholder="Nombre del Jefe de Frente"
                  icon={FiShield}
                  label="Supervisor (Jefe de Frente)"
                  helpText="💡 Sugerencias del catálogo de cuadrillas e historial."
                />
              </>
            )}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Observación</label>
              <input type="text" placeholder="Opcional" value={formData.observacion} onChange={(e) => setFormData({ ...formData, observacion: e.target.value })} className="input-glass w-full" />
            </div>

            <div className="border-t border-white/10 pt-4">
              <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                <FiPackage className="w-4 h-4 text-neon-blue" /> Productos del Movimiento ({detalles.length})
              </h3>
              <div className="relative mb-3">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input type="text" placeholder="Buscar producto por nombre o código..." value={currentItem.search} onChange={(e) => setCurrentItem({ ...currentItem, search: e.target.value, item_id: '' })} className="input-glass w-full pl-10 pr-10 text-sm" />
                {currentItem.search && (
                  <button type="button" onClick={() => setCurrentItem({ ...currentItem, search: '', item_id: '' })} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"><FiX className="w-4 h-4" /></button>
                )}
              </div>
              {currentItem.search && !currentItem.item_id && (
                <div className="glass rounded-xl border border-white/10 max-h-56 overflow-y-auto mb-3">
                  {filteredItems.length === 0 ? (
                    <p className="text-center text-gray-500 text-sm py-4">No se encontraron productos</p>
                  ) : (
                    filteredItems.map(item => (
                      <button key={item.id} type="button" onClick={() => setCurrentItem({ ...currentItem, item_id: item.id.toString(), search: '' })} className="w-full text-left px-3 py-2 hover:bg-white/10 transition-colors border-b border-white/5 last:border-b-0">
                        <p className="text-sm text-white font-medium truncate">{item.nombre}</p>
                        <p className="text-xs text-gray-400">{item.codigo} · Stock: <span className={item.stock <= (item.stock_minimo || 5) ? 'text-neon-pink' : 'text-neon-green'}>{item.stock}</span> {item.unidad_medida || 'und'}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
              {selectedItemData && (
                <div className="glass rounded-xl p-3 flex items-center gap-2 mb-3 border border-neon-blue/30">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-medium truncate">{selectedItemData.nombre}</p>
                    <p className="text-xs text-gray-400">{selectedItemData.codigo} · Stock: {selectedItemData.stock} {selectedItemData.unidad_medida || 'und'}</p>
                  </div>
                  <button type="button" onClick={() => setCurrentItem({ ...currentItem, item_id: '', search: '' })} className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"><FiX className="w-4 h-4" /></button>
                </div>
              )}
              <div className="grid grid-cols-12 gap-2 mb-3">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={currentItem.cantidad}
                  onChange={(e) => setCurrentItem({ ...currentItem, cantidad: e.target.value })}
                  className="input-glass col-span-8 text-sm"
                  placeholder="Cantidad"
                  disabled={!currentItem.item_id}
                />
                <button type="button" onClick={handleAddDetalle} disabled={!currentItem.item_id} className={`col-span-4 rounded-xl flex items-center justify-center gap-1 font-medium transition-all text-sm ${currentItem.item_id ? 'btn-neon text-white' : 'bg-gray-700/50 text-gray-500 cursor-not-allowed'}`}>
                  <FiPlus className="w-4 h-4" /> Agregar
                </button>
              </div>
              {detalles.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {detalles.map((d) => (
                    <div key={d.item_id} className="glass rounded-xl p-3 flex justify-between items-center">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-white font-medium truncate">{d.item_nombre}</p>
                        <p className="text-xs text-gray-400">{d.item_codigo} · Stock actual: {d.stock_actual}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-sm font-bold ${formData.tipo === 'entrada' ? 'text-neon-green' : 'text-neon-pink'}`}>{formData.tipo === 'entrada' ? '+' : '-'}{d.cantidad} {d.unidad_medida}</span>
                        <button type="button" onClick={() => setDetalles(detalles.filter(x => x.item_id !== d.item_id))} className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20"><FiTrash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button type="submit" disabled={submitting || detalles.length === 0} className={`w-full py-3 rounded-xl font-medium text-white flex items-center justify-center gap-2 ${submitting || detalles.length === 0 ? 'bg-gray-700 cursor-not-allowed opacity-50' : formData.tipo === 'entrada' ? 'bg-gradient-to-r from-neon-green/80 to-neon-blue/80 hover:from-neon-green hover:to-neon-blue' : 'bg-gradient-to-r from-neon-pink/80 to-neon-blue/80 hover:from-neon-pink hover:to-neon-blue'} transition-all`}>
              {submitting ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>Registrando...</> : <><FiClock className="w-4 h-4" />Registrar Movimiento ({detalles.length} productos)</>}
            </button>
          </form>
        </div>

        {/* HISTORIAL */}
        <div className="glass rounded-2xl p-6 border border-white/5">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold text-white flex items-center gap-2">
              <FiClock className="w-5 h-5 text-neon-green" /> Historial ({totalItems})
            </h2>
            <div className="flex gap-2">
              <button onClick={exportToExcel} className="px-3 py-2 rounded-lg glass text-gray-400 hover:text-white flex items-center gap-1 text-xs" title="Exportar a Excel"><FiDownload className="w-4 h-4" /> Excel</button>
              <button onClick={fetchMovimientos} className="p-2 rounded-lg glass text-gray-400 hover:text-white"><FiRefreshCw className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="space-y-2 mb-4">
            <div className="grid grid-cols-3 gap-2">
              <select value={filtros.tipo} onChange={(e) => { setFiltros({ ...filtros, tipo: e.target.value }); setCurrentPage(1); }} className="input-glass text-xs">
                <option value="">Todos</option><option value="entrada">Entradas</option><option value="salida">Salidas</option>
              </select>
              <input type="date" value={filtros.fecha_desde} onChange={(e) => { setFiltros({ ...filtros, fecha_desde: e.target.value }); setCurrentPage(1); }} className="input-glass text-xs" placeholder="Desde" />
              <input type="date" value={filtros.fecha_hasta} onChange={(e) => { setFiltros({ ...filtros, fecha_hasta: e.target.value }); setCurrentPage(1); }} className="input-glass text-xs" placeholder="Hasta" />
            </div>
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input type="text" placeholder="Buscar por documento, proveedor, destino, supervisor..." value={filtros.search} onChange={(e) => { setFiltros({ ...filtros, search: e.target.value }); setCurrentPage(1); }} className="input-glass w-full pl-10 text-sm" />
            </div>
          </div>
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {movimientos.length === 0 ? (
              <p className="text-center text-gray-500 text-sm py-8">No hay movimientos registrados</p>
            ) : (
              movimientos.map((mov) => (
                <div key={mov.id} onClick={() => { setSelectedMovimiento(mov); setShowDetailModal(true); }} className="glass rounded-xl p-3 hover:bg-white/5 cursor-pointer transition-all">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${mov.tipo === 'entrada' ? 'bg-neon-green/20 text-neon-green' : 'bg-neon-pink/20 text-neon-pink'}`}>{mov.tipo === 'entrada' ? '+ Entrada' : '- Salida'}</span>
                      <span className="text-xs text-gray-400">{mov.fecha}</span>
                    </div>
                    <span className="text-xs text-gray-500">#{mov.id}</span>
                  </div>
                  <div className="text-xs text-gray-400 space-y-1">
                    {mov.numero_documento && <p className="flex items-center gap-1"><FiFileText className="w-3 h-3" /> {mov.numero_documento}</p>}
                    {mov.proveedor && <p className="flex items-center gap-1"><FiTruck className="w-3 h-3" /> {mov.proveedor}</p>}
                    {mov.destino && <p className="flex items-center gap-1"><FiTruck className="w-3 h-3" /> Capataz: {mov.destino}</p>}
                    {mov.supervisor && <p className="flex items-center gap-1 text-neon-cyan"><FiShield className="w-3 h-3" /> Sup: {mov.supervisor}</p>}
                    <p className="flex items-center gap-1 text-neon-blue"><FiPackage className="w-3 h-3" /> {mov.detalles?.length || 0} producto(s)</p>
                  </div>
                </div>
              ))
            )}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
              <span className="text-xs text-gray-400">Página {currentPage} de {totalPages}</span>
              <div className="flex items-center gap-1">
                <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="p-1.5 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30"><FiChevronLeft className="w-4 h-4" /></button>
                {getPageNumbers().map(page => (
                  <button key={page} onClick={() => goToPage(page)} className={`px-2.5 py-1 rounded-lg text-xs ${page === currentPage ? 'bg-neon-blue text-white font-semibold' : 'glass text-gray-400 hover:text-white'}`}>{page}</button>
                ))}
                <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} className="p-1.5 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30"><FiChevronRight className="w-4 h-4" /></button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL DE DETALLE */}
      {showDetailModal && selectedMovimiento && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass rounded-2xl w-full max-w-2xl p-6 border border-white/10 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                <FiEye className="w-5 h-5 text-neon-blue" /> Movimiento #{selectedMovimiento.id}
              </h2>
              <div className="flex gap-2">
                {isAdmin() && (
                  <>
                    <button onClick={handleEditClick} className="px-3 py-1.5 rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/40 transition-colors flex items-center gap-1 text-sm">
                      <FiEdit2 className="w-4 h-4" /> Editar
                    </button>
                    <button onClick={handleDeleteMovimiento} disabled={deleting} className="px-3 py-1.5 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600/40 transition-colors flex items-center gap-1 text-sm disabled:opacity-50">
                      {deleting ? (
                        <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>Eliminando...</>
                      ) : (
                        <><FiTrash2 className="w-4 h-4" /> Eliminar</>
                      )}
                    </button>
                  </>
                )}
                <button onClick={() => setShowDetailModal(false)} className="p-2 rounded-lg text-gray-400 hover:text-white"><FiX className="w-5 h-5" /></button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-4 text-sm">
              <div className="glass rounded-lg p-3">
                <p className="text-xs text-gray-400">Tipo</p>
                <p className={`font-medium ${selectedMovimiento.tipo === 'entrada' ? 'text-neon-green' : 'text-neon-pink'}`}>{selectedMovimiento.tipo === 'entrada' ? '+ Entrada' : '- Salida'}</p>
              </div>
              <div className="glass rounded-lg p-3">
                <p className="text-xs text-gray-400">Fecha</p>
                <p className="text-white font-medium">{selectedMovimiento.fecha}</p>
              </div>
              {selectedMovimiento.numero_documento && (
                <div className="glass rounded-lg p-3"><p className="text-xs text-gray-400">N° Documento</p><p className="text-white font-medium">{selectedMovimiento.numero_documento}</p></div>
              )}
              {selectedMovimiento.proveedor && (
                <div className="glass rounded-lg p-3"><p className="text-xs text-gray-400">Proveedor</p><p className="text-white font-medium">{selectedMovimiento.proveedor}</p></div>
              )}
              {selectedMovimiento.destino && (
                <div className="glass rounded-lg p-3"><p className="text-xs text-gray-400">Destino (Capataz)</p><p className="text-white font-medium">{selectedMovimiento.destino}</p></div>
              )}
              {selectedMovimiento.supervisor && (
                <div className="glass rounded-lg p-3"><p className="text-xs text-gray-400 flex items-center gap-1"><FiShield className="w-3 h-3" /> Supervisor (Jefe de Frente)</p><p className="text-white font-medium">{selectedMovimiento.supervisor}</p></div>
              )}
              {selectedMovimiento.usuario_email && (
                <div className="glass rounded-lg p-3 col-span-2"><p className="text-xs text-gray-400 flex items-center gap-1"><FiUser className="w-3 h-3" /> Registrado por</p><p className="text-white font-medium text-sm">{selectedMovimiento.usuario_email}</p></div>
              )}
              {selectedMovimiento.observacion && (
                <div className="glass rounded-lg p-3 col-span-2"><p className="text-xs text-gray-400">Observación</p><p className="text-white text-sm">{selectedMovimiento.observacion}</p></div>
              )}
            </div>
            <h3 className="text-md font-semibold text-white mb-2 flex items-center gap-2"><FiPackage className="w-4 h-4 text-neon-blue" /> Productos ({selectedMovimiento.detalles?.length || 0})</h3>
            <div className="space-y-2">
              {selectedMovimiento.detalles?.map((det) => (
                <div key={det.id} className="glass rounded-lg p-3 flex justify-between items-center">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-medium truncate">{det.item_nombre || `Item #${det.item_id}`}</p>
                    <p className="text-xs text-gray-400">{det.item_codigo}</p>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold ${selectedMovimiento.tipo === 'entrada' ? 'text-neon-green' : 'text-neon-pink'}`}>{selectedMovimiento.tipo === 'entrada' ? '+' : '-'}{det.cantidad}</p>
                    <p className="text-xs text-gray-500">{det.stock_anterior} → {det.stock_nuevo}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE EDICIÓN */}
      {isEditing && editFormData && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass rounded-2xl w-full max-w-2xl p-6 border border-white/10 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                <FiEdit2 className="w-5 h-5 text-neon-blue" /> Editar Movimiento #{selectedMovimiento.id}
              </h2>
              <button onClick={() => { setIsEditing(false); setSelectedMovimiento(null); }} className="p-2 rounded-lg text-gray-400 hover:text-white"><FiX className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={() => setEditFormData({ ...editFormData, tipo: 'entrada' })} className={`py-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all ${editFormData.tipo === 'entrada' ? 'bg-neon-green/20 text-neon-green border-2 border-neon-green' : 'glass text-gray-400 border-2 border-transparent'}`}><FiPlus className="w-4 h-4" /> Entrada</button>
                <button type="button" onClick={() => setEditFormData({ ...editFormData, tipo: 'salida' })} className={`py-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all ${editFormData.tipo === 'salida' ? 'bg-neon-pink/20 text-neon-pink border-2 border-neon-pink' : 'glass text-gray-400 border-2 border-transparent'}`}><FiMinus className="w-4 h-4" /> Salida</button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1"><FiCalendar className="w-3 h-3" /> Fecha</label>
                  <input type="date" value={editFormData.fecha} onChange={(e) => setEditFormData({ ...editFormData, fecha: e.target.value })} className="input-glass w-full" required />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1"><FiFileText className="w-3 h-3" /> N° Documento</label>
                  <input type="text" value={editFormData.numero_documento} onChange={(e) => setEditFormData({ ...editFormData, numero_documento: e.target.value })} className="input-glass w-full" />
                </div>
              </div>
              {editFormData.tipo === 'entrada' && (
                <div>
                  <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1"><FiTruck className="w-3 h-3" /> Proveedor</label>
                  <input type="text" value={editFormData.proveedor} onChange={(e) => setEditFormData({ ...editFormData, proveedor: e.target.value })} className="input-glass w-full" />
                </div>
              )}
              {editFormData.tipo === 'salida' && (
                <>
                  <AutocompleteInput
                    value={editFormData.destino}
                    onChange={(val) => setEditFormData({ ...editFormData, destino: val })}
                    onSelect={handleEditCapatazSelect}
                    fetchSuggestions={fetchCapataces}
                    placeholder="Nombre del Capataz"
                    icon={FiTruck}
                    label="Destino (Capataz)"
                    required
                  />
                  <AutocompleteInput
                    value={editFormData.supervisor}
                    onChange={(val) => setEditFormData({ ...editFormData, supervisor: val })}
                    fetchSuggestions={fetchSupervisores}
                    placeholder="Nombre del Jefe de Frente"
                    icon={FiShield}
                    label="Supervisor (Jefe de Frente)"
                  />
                </>
              )}
              <div>
                <label className="block text-xs text-gray-400 mb-1">Observación</label>
                <input type="text" value={editFormData.observacion} onChange={(e) => setEditFormData({ ...editFormData, observacion: e.target.value })} className="input-glass w-full" />
              </div>

              <div className="border-t border-white/10 pt-4">
                <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2"><FiPackage className="w-4 h-4 text-neon-blue" /> Productos ({editDetalles.length})</h3>
                <p className="text-xs text-gray-500 mb-3">
                  💡 Si pones <strong>0</strong> en la cantidad, ese producto se eliminará del movimiento al guardar.
                </p>
                <div className="relative mb-3">
                  <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input type="text" placeholder="Buscar producto para agregar..." value={editCurrentItem.search} onChange={(e) => setEditCurrentItem({ ...editCurrentItem, search: e.target.value, item_id: '' })} className="input-glass w-full pl-10 pr-10 text-sm" />
                  {editCurrentItem.search && <button type="button" onClick={() => setEditCurrentItem({ ...editCurrentItem, search: '', item_id: '' })} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"><FiX className="w-4 h-4" /></button>}
                </div>
                {editCurrentItem.search && !editCurrentItem.item_id && (
                  <div className="glass rounded-xl border border-white/10 max-h-56 overflow-y-auto mb-3">
                    {filteredEditItems.length === 0 ? <p className="text-center text-gray-500 text-sm py-4">No se encontraron productos</p> : (
                      filteredEditItems.map(item => (
                        <button key={item.id} type="button" onClick={() => setEditCurrentItem({ ...editCurrentItem, item_id: item.id.toString(), search: '' })} className="w-full text-left px-3 py-2 hover:bg-white/10 transition-colors border-b border-white/5 last:border-b-0">
                          <p className="text-sm text-white font-medium truncate">{item.nombre}</p>
                          <p className="text-xs text-gray-400">{item.codigo} · Stock: <span className={item.stock <= (item.stock_minimo || 5) ? 'text-neon-pink' : 'text-neon-green'}>{item.stock}</span> {item.unidad_medida || 'und'}</p>
                        </button>
                      ))
                    )}
                  </div>
                )}
                {selectedEditItemData && (
                  <div className="glass rounded-xl p-3 flex items-center gap-2 mb-3 border border-neon-blue/30">
                    <div className="flex-1 min-w-0"><p className="text-sm text-white font-medium truncate">{selectedEditItemData.nombre}</p><p className="text-xs text-gray-400">{selectedEditItemData.codigo} · Stock: {selectedEditItemData.stock} {selectedEditItemData.unidad_medida || 'und'}</p></div>
                    <button type="button" onClick={() => setEditCurrentItem({ ...editCurrentItem, item_id: '', search: '' })} className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"><FiX className="w-4 h-4" /></button>
                  </div>
                )}
                <div className="grid grid-cols-12 gap-2 mb-3">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editCurrentItem.cantidad}
                    onChange={(e) => setEditCurrentItem({ ...editCurrentItem, cantidad: e.target.value })}
                    className="input-glass col-span-8 text-sm"
                    placeholder="Cantidad"
                    disabled={!editCurrentItem.item_id}
                  />
                  <button type="button" onClick={handleAddEditDetalle} disabled={!editCurrentItem.item_id} className={`col-span-4 rounded-xl flex items-center justify-center gap-1 font-medium transition-all text-sm ${editCurrentItem.item_id ? 'btn-neon text-white' : 'bg-gray-700/50 text-gray-500 cursor-not-allowed'}`}><FiPlus className="w-4 h-4" /> Agregar</button>
                </div>
                {editDetalles.length > 0 && (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {editDetalles.map((d) => (
                      <div key={d.item_id} className={`glass rounded-xl p-3 flex justify-between items-center ${Number(d.cantidad) === 0 ? 'opacity-50 border border-red-500/30' : ''}`}>
                        <div className="flex-1 min-w-0"><p className="text-sm text-white font-medium truncate">{d.item_nombre}</p><p className="text-xs text-gray-400">{d.item_codigo} · Stock actual: {d.stock_actual}</p></div>
                        <div className="flex items-center gap-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={d.cantidad}
                            onChange={(e) => handleEditDetalleCantidadChange(d.item_id, e.target.value)}
                            className={`w-20 input-glass text-sm font-bold text-center ${editFormData.tipo === 'entrada' ? 'text-neon-green' : 'text-neon-pink'}`}
                          />
                          <button type="button" onClick={() => setEditDetalles(editDetalles.filter(x => x.item_id !== d.item_id))} className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20"><FiTrash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button type="submit" disabled={submitting} className={`w-full py-3 rounded-xl font-medium text-white flex items-center justify-center gap-2 ${submitting ? 'bg-gray-700 cursor-not-allowed opacity-50' : 'bg-gradient-to-r from-neon-blue/80 to-neon-pink/80 hover:from-neon-blue hover:to-neon-pink'} transition-all`}>
                {submitting ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>Actualizando...</> : <><FiRefreshCw className="w-4 h-4" />Guardar Cambios ({editDetalles.filter(d => Number(d.cantidad) > 0).length} productos)</>}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
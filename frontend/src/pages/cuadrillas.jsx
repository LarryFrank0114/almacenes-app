'use client';

import { useEffect, useState, useCallback } from 'react';
import { cuadrillaService } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  FiPlus, FiSearch, FiEdit2, FiTrash2, FiX, FiRefreshCw,
  FiUpload, FiDownload, FiUsers, FiShield, FiChevronLeft,
  FiChevronRight, FiFilter, FiUser, FiPhone, FiMapPin
} from 'react-icons/fi';

const PAGE_SIZE = 20;

const CATEGORIAS_SUGERIDAS = [
  'Redes Secundarias',
  'Redes Primarias',
  'Obras Civiles',
  'Electromecánica',
];

export default function Cuadrillas() {
  const { isAdmin } = useAuth();

  const [cuadrillas, setCuadrillas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);

  const [filtros, setFiltros] = useState({
    search: '',
    supervisor: '',
    categoria_red: '',
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [stats, setStats] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    capataz: '',
    contacto: '',
    supervisor: '',
    codigo_frente: '',
    contacto_jefe: '',
    categoria_red: '',
    sector: '',
    socio: '',
  });

  useEffect(() => {
    fetchCuadrillas();
    fetchStats();
  }, [currentPage, filtros]);

  const fetchCuadrillas = useCallback(async () => {
    try {
      setLoading(true);
      const params = { skip: (currentPage - 1) * PAGE_SIZE, limit: PAGE_SIZE };
      if (filtros.search) params.search = filtros.search;
      if (filtros.supervisor) params.supervisor = filtros.supervisor;
      if (filtros.categoria_red) params.categoria_red = filtros.categoria_red;

      const res = await cuadrillaService.getAll(params);
      setCuadrillas(res.data.data || []);
      setTotalItems(res.data.total || 0);
      setTotalPages(res.data.pages || 1);
    } catch (error) {
      console.error('Error al cargar cuadrillas:', error);
      toast.error('Error al cargar cuadrillas');
    } finally {
      setLoading(false);
    }
  }, [currentPage, filtros]);

  const fetchStats = async () => {
    try {
      const res = await cuadrillaService.stats();
      setStats(res.data);
    } catch (error) {
      console.error('Error stats:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      capataz: '',
      contacto: '',
      supervisor: '',
      codigo_frente: '',
      contacto_jefe: '',
      categoria_red: '',
      sector: '',
      socio: '',
    });
    setEditingId(null);
  };

  const openCreate = () => {
    resetForm();
    setShowModal(true);
  };

  const openEdit = (c) => {
    setFormData({
      capataz: c.capataz || '',
      contacto: c.contacto || '',
      supervisor: c.supervisor || '',
      codigo_frente: c.codigo_frente || '',
      contacto_jefe: c.contacto_jefe || '',
      categoria_red: c.categoria_red || '',
      sector: c.sector || '',
      socio: c.socio || '',
    });
    setEditingId(c.id);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin()) return toast.error('Solo administradores');
    if (!formData.capataz.trim()) return toast.error('El capataz es obligatorio');

    try {
      setSubmitting(true);
      const payload = {
        capataz: formData.capataz.trim(),
        contacto: formData.contacto?.trim() || null,
        supervisor: formData.supervisor?.trim() || null,
        codigo_frente: formData.codigo_frente?.trim() || null,
        contacto_jefe: formData.contacto_jefe?.trim() || null,
        categoria_red: formData.categoria_red?.trim() || null,
        sector: formData.sector?.trim() || null,
        socio: formData.socio?.trim() || null,
      };

      if (editingId) {
        await cuadrillaService.update(editingId, payload);
        toast.success('✅ Cuadrilla actualizada');
      } else {
        await cuadrillaService.create(payload);
        toast.success('✅ Cuadrilla creada');
      }

      setShowModal(false);
      resetForm();
      fetchCuadrillas();
      fetchStats();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al guardar');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (c) => {
    if (!isAdmin()) return toast.error('Solo administradores');
    const ok = confirm(`¿Eliminar la cuadrilla "${c.capataz}"?\n\n(Se marca como inactiva)`);
    if (!ok) return;

    try {
      await cuadrillaService.delete(c.id);
      toast.success('✅ Cuadrilla eliminada');
      fetchCuadrillas();
      fetchStats();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al eliminar');
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isAdmin()) return toast.error('Solo administradores');

    try {
      setImporting(true);
      toast.loading('Importando Excel...', { id: 'import-cuadrillas' });
      const res = await cuadrillaService.importExcel(file);
      const d = res.data;
      toast.success(
        `✅ Importado: ${d.creados} creadas, ${d.actualizados} actualizadas, ${d.omitidos} omitidas`,
        { id: 'import-cuadrillas', duration: 5000 }
      );
      if (d.errores > 0) {
        toast.error(`⚠️ ${d.errores} errores (revisa la consola)`, { id: 'import-errors' });
        console.warn('Errores importación:', d.detalle_errores);
      }
      fetchCuadrillas();
      fetchStats();
    } catch (error) {
      toast.error(error.response?.data?.detail || '❌ Error al importar', { id: 'import-cuadrillas' });
    } finally {
      setImporting(false);
      e.target.value = ''; // reset input
    }
  };

  const exportToExcel = () => {
    try {
      if (cuadrillas.length === 0) {
        return toast.error('No hay cuadrillas para exportar');
      }

      const rows = cuadrillas.map(c => ({
        'Capataz': c.capataz || '—',
        'Contacto': c.contacto || '—',
        'Supervisor (Jefe de Frente)': c.supervisor || '—',
        'Código Frente': c.codigo_frente || '—',
        'Contacto Jefe': c.contacto_jefe || '—',
        'Categoría Red': c.categoria_red || '—',
        'Sector': c.sector || '—',
        'Socio': c.socio || '—',
        'Activo': c.activo ? 'Sí' : 'No',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Cuadrillas');

      const today = new Date();
      const fecha = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      XLSX.writeFile(wb, `cuadrillas_${fecha}.xlsx`);
      toast.success(`✅ Excel generado (${cuadrillas.length} cuadrillas)`);
    } catch (error) {
      toast.error('❌ Error al exportar');
    }
  };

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

  const clearFiltros = () => {
    setFiltros({ search: '', supervisor: '', categoria_red: '' });
    setCurrentPage(1);
  };

  const hasFiltros = filtros.search || filtros.supervisor || filtros.categoria_red;

  if (loading && cuadrillas.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-gray-400 animate-pulse">Cargando cuadrillas...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold neon-text-blue flex items-center gap-2">
            <FiUsers className="w-8 h-8" /> Cuadrillas
          </h1>
          <p className="text-gray-400 mt-1">
            Catálogo de capataces, supervisores y frentes de trabajo
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={exportToExcel}
            className="btn-glass text-white flex items-center gap-2 px-3 py-2"
          >
            <FiDownload className="w-4 h-4" /> Excel
          </button>
          {isAdmin() && (
            <>
              <label className={`btn-glass text-white flex items-center gap-2 px-3 py-2 cursor-pointer ${importing ? 'opacity-50 pointer-events-none' : ''}`}>
                <FiUpload className="w-4 h-4" />
                {importing ? 'Importando...' : 'Importar Excel'}
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportExcel}
                  className="hidden"
                  disabled={importing}
                />
              </label>
              <button
                onClick={openCreate}
                className="btn-neon text-white flex items-center gap-2 px-3 py-2"
              >
                <FiPlus className="w-4 h-4" /> Nueva Cuadrilla
              </button>
            </>
          )}
        </div>
      </div>

      {/* STATS */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="glass rounded-2xl p-4 border border-white/5">
            <p className="text-xs text-gray-400 mb-1">Total Cuadrillas Activas</p>
            <p className="text-3xl font-bold text-neon-blue">{stats.total}</p>
          </div>
          <div className="glass rounded-2xl p-4 border border-white/5">
            <p className="text-xs text-gray-400 mb-2 flex items-center gap-1">
              <FiShield className="w-3 h-3" /> Por Categoría
            </p>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {(stats.por_categoria || []).map((c, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span className="text-gray-300 truncate">{c.categoria}</span>
                  <span className="text-neon-green font-semibold">{c.total}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="glass rounded-2xl p-4 border border-white/5">
            <p className="text-xs text-gray-400 mb-2 flex items-center gap-1">
              <FiUser className="w-3 h-3" /> Top Supervisores
            </p>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {(stats.por_supervisor || []).slice(0, 5).map((s, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span className="text-gray-300 truncate">{s.supervisor}</span>
                  <span className="text-neon-cyan font-semibold">{s.total}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FILTROS */}
      <div className="glass rounded-2xl p-4 border border-white/5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-2">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder="Buscar por capataz, supervisor, código frente o sector..."
              value={filtros.search}
              onChange={(e) => { setFiltros({ ...filtros, search: e.target.value }); setCurrentPage(1); }}
              className="input-glass w-full pl-10 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Filtrar por supervisor..."
            value={filtros.supervisor}
            onChange={(e) => { setFiltros({ ...filtros, supervisor: e.target.value }); setCurrentPage(1); }}
            className="input-glass text-sm"
          />
          <select
            value={filtros.categoria_red}
            onChange={(e) => { setFiltros({ ...filtros, categoria_red: e.target.value }); setCurrentPage(1); }}
            className="input-glass text-sm"
          >
            <option value="">Todas las categorías</option>
            {CATEGORIAS_SUGERIDAS.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
        {hasFiltros && (
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/10">
            <span className="text-xs text-gray-400">
              {totalItems} resultado(s) con filtros activos
            </span>
            <button
              onClick={clearFiltros}
              className="text-xs text-neon-pink hover:text-white flex items-center gap-1"
            >
              <FiX className="w-3 h-3" /> Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {/* TABLA */}
      <div className="glass rounded-2xl p-4 border border-white/5 overflow-hidden">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <FiUsers className="w-5 h-5 text-neon-green" /> Listado ({totalItems})
          </h2>
          <button
            onClick={() => { fetchCuadrillas(); fetchStats(); }}
            className="p-2 rounded-lg glass text-gray-400 hover:text-white"
            title="Refrescar"
          >
            <FiRefreshCw className="w-4 h-4" />
          </button>
        </div>

        {cuadrillas.length === 0 ? (
          <div className="text-center py-12">
            <FiUsers className="w-16 h-16 text-gray-600 mx-auto mb-3" />
            <p className="text-gray-400 mb-2">
              {hasFiltros ? 'No hay cuadrillas con esos filtros' : 'No hay cuadrillas registradas'}
            </p>
            {!hasFiltros && isAdmin() && (
              <p className="text-xs text-gray-500">
                Importa el Excel maestro o crea una manualmente
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-white/10">
                  <th className="text-left py-2 px-2">Capataz</th>
                  <th className="text-left py-2 px-2">Supervisor</th>
                  <th className="text-left py-2 px-2">Categoría</th>
                  <th className="text-left py-2 px-2">Código Frente</th>
                  <th className="text-left py-2 px-2">Sector</th>
                  <th className="text-left py-2 px-2">Socio</th>
                  <th className="text-right py-2 px-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cuadrillas.map((c) => (
                  <tr key={c.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                    <td className="py-2 px-2">
                      <p className="text-white font-medium truncate max-w-[180px]">{c.capataz}</p>
                      {c.contacto && (
                        <p className="text-gray-500 text-[10px] flex items-center gap-1">
                          <FiPhone className="w-2.5 h-2.5" /> {c.contacto}
                        </p>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      <p className="text-neon-cyan truncate max-w-[180px]">{c.supervisor || '—'}</p>
                      {c.contacto_jefe && (
                        <p className="text-gray-500 text-[10px] flex items-center gap-1">
                          <FiPhone className="w-2.5 h-2.5" /> {c.contacto_jefe}
                        </p>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {c.categoria_red ? (
                        <span className="px-2 py-0.5 rounded-full bg-neon-blue/20 text-neon-blue text-[10px] whitespace-nowrap">
                          {c.categoria_red}
                        </span>
                      ) : (
                        <span className="text-gray-500">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-gray-300">{c.codigo_frente || '—'}</td>
                    <td className="py-2 px-2 text-gray-300">
                      {c.sector ? (
                        <span className="flex items-center gap-1">
                          <FiMapPin className="w-3 h-3 text-gray-500" /> {c.sector}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="py-2 px-2 text-gray-300">{c.socio || '—'}</td>
                    <td className="py-2 px-2 text-right">
                      {isAdmin() && (
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openEdit(c)}
                            className="p-1.5 rounded-lg text-blue-400 hover:bg-blue-500/20"
                            title="Editar"
                          >
                            <FiEdit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(c)}
                            className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20"
                            title="Eliminar"
                          >
                            <FiTrash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINACIÓN */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
            <span className="text-xs text-gray-400">
              Página {currentPage} de {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30"
              >
                <FiChevronLeft className="w-4 h-4" />
              </button>
              {getPageNumbers().map(page => (
                <button
                  key={page}
                  onClick={() => goToPage(page)}
                  className={`px-2.5 py-1 rounded-lg text-xs ${
                    page === currentPage
                      ? 'bg-neon-blue text-white font-semibold'
                      : 'glass text-gray-400 hover:text-white'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30"
              >
                <FiChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL CREAR / EDITAR */}
      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass rounded-2xl w-full max-w-2xl p-6 border border-white/10 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                {editingId ? (
                  <><FiEdit2 className="w-5 h-5 text-neon-blue" /> Editar Cuadrilla</>
                ) : (
                  <><FiPlus className="w-5 h-5 text-neon-green" /> Nueva Cuadrilla</>
                )}
              </h2>
              <button
                onClick={() => { setShowModal(false); resetForm(); }}
                className="p-2 rounded-lg text-gray-400 hover:text-white"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">
                    Capataz * <span className="text-gray-600">(obligatorio)</span>
                  </label>
                  <input
                    type="text"
                    value={formData.capataz}
                    onChange={(e) => setFormData({ ...formData, capataz: e.target.value })}
                    className="input-glass w-full"
                    required
                    placeholder="Nombre completo del capataz"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Contacto (Capataz)</label>
                  <input
                    type="text"
                    value={formData.contacto}
                    onChange={(e) => setFormData({ ...formData, contacto: e.target.value })}
                    className="input-glass w-full"
                    placeholder="Celular / Teléfono"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1">
                    <FiShield className="w-3 h-3" /> Supervisor (Jefe de Frente)
                  </label>
                  <input
                    type="text"
                    value={formData.supervisor}
                    onChange={(e) => setFormData({ ...formData, supervisor: e.target.value })}
                    className="input-glass w-full"
                    placeholder="Nombre del Jefe de Frente"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Código Frente</label>
                  <input
                    type="text"
                    value={formData.codigo_frente}
                    onChange={(e) => setFormData({ ...formData, codigo_frente: e.target.value })}
                    className="input-glass w-full"
                    placeholder="Ej: RS-01"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Contacto Jefe</label>
                  <input
                    type="text"
                    value={formData.contacto_jefe}
                    onChange={(e) => setFormData({ ...formData, contacto_jefe: e.target.value })}
                    className="input-glass w-full"
                    placeholder="Celular del supervisor"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Categoría Red</label>
                  <select
                    value={formData.categoria_red}
                    onChange={(e) => setFormData({ ...formData, categoria_red: e.target.value })}
                    className="input-glass w-full"
                  >
                    <option value="">— Seleccionar —</option>
                    {CATEGORIAS_SUGERIDAS.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Sector</label>
                  <input
                    type="text"
                    value={formData.sector}
                    onChange={(e) => setFormData({ ...formData, sector: e.target.value })}
                    className="input-glass w-full"
                    placeholder="Ej: Norte, Centro"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">Socio</label>
                  <input
                    type="text"
                    value={formData.socio}
                    onChange={(e) => setFormData({ ...formData, socio: e.target.value })}
                    className="input-glass w-full"
                    placeholder="Nombre del socio (opcional)"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); resetForm(); }}
                  className="flex-1 py-3 rounded-xl glass text-gray-300 hover:text-white font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`flex-1 py-3 rounded-xl font-medium text-white flex items-center justify-center gap-2 ${
                    submitting
                      ? 'bg-gray-700 cursor-not-allowed opacity-50'
                      : 'btn-neon'
                  }`}
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Guardando...
                    </>
                  ) : (
                    <>
                      <FiRefreshCw className="w-4 h-4" />
                      {editingId ? 'Actualizar' : 'Crear'} Cuadrilla
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
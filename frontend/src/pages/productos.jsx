'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';
import { 
  FiSearch, FiFilter, FiX, FiEdit2, FiTrash2, 
  FiChevronLeft, FiChevronRight, FiRefreshCw, FiBox,
  FiEye, FiChevronsLeft, FiChevronsRight, FiPlus,
  FiArrowUp, FiArrowDown, FiDownload // ✅ NUEVO
} from 'react-icons/fi';
import { itemService, warehouseService } from '../services/api';

const PAGE_SIZE = 50;

export default function Productos() {
  const { t } = useTranslation();
  const { canEdit, canDelete, canCreate } = useAuth();
  const router = useRouter();
  
  const [items, setItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [categorias, setCategorias] = useState([]);
  const [isCreating, setIsCreating] = useState(false);
  const [exporting, setExporting] = useState(false); // ✅ NUEVO
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [sortField, setSortField] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  
  const [formData, setFormData] = useState({
    nombre: '',
    codigo: '',
    descripcion: '',
    categoria: '',
    stock: '',
    stock_minimo: '',
    precio: '',
    precio_costo: '',
    unidad_medida: '',
    ubicacion: '',
    almacen_id: ''
  });

  useEffect(() => {
    fetchWarehouses();
    fetchCategorias();
  }, []);

  // ✅ Leer ?search= de la URL
  useEffect(() => {
    if (router.isReady && router.query.search) {
      setSearchTerm(String(router.query.search));
      setCurrentPage(1);
    }
  }, [router.isReady, router.query.search]);

  // ✅ Leer ?categoria= de la URL (para JARVIS)
  useEffect(() => {
    if (router.isReady && router.query.categoria) {
      setSelectedCategory(String(router.query.categoria));
      setCurrentPage(1);
    }
  }, [router.isReady, router.query.categoria]);

  useEffect(() => {
    fetchItems();
  }, [currentPage, searchTerm, selectedWarehouse, selectedCategory]);

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        skip: (currentPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      };
      if (searchTerm) params.search = searchTerm;
      if (selectedWarehouse) params.almacen_id = selectedWarehouse;
      if (selectedCategory) params.categoria = selectedCategory;
      
      const res = await itemService.getPaginated(params);
      setItems(res.data.data || []);
      setTotalItems(res.data.total || 0);
      setTotalPages(res.data.pages || 1);
    } catch (error) {
      console.error('Error al cargar items:', error);
      toast.error(t('products.errorLoading'));
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm, selectedWarehouse, selectedCategory, t]);

  const fetchWarehouses = async () => {
    try {
      const res = await warehouseService.getAll();
      const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      setWarehouses(data);
    } catch (error) {
      console.error('Error al cargar almacenes:', error);
    }
  };

  const fetchCategorias = async () => {
    try {
      const res = await itemService.getAll({ limit: 10000 });
      const allItems = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      const uniqueCategorias = [...new Set(
        allItems.map(i => i.categoria).filter(Boolean).map(c => c.trim())
      )].sort();
      setCategorias(uniqueCategorias);
    } catch (error) {
      console.error('Error al cargar categorías:', error);
    }
  };

  const handleFilterChange = (setter) => (value) => {
    setter(value);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setSelectedWarehouse('');
    setSelectedCategory('');
    setCurrentPage(1);
    setSortField('');
    setSortOrder('asc');
    router.replace('/productos', undefined, { shallow: true });
  };

  // ✅ NUEVO: Exportar Excel respetando los filtros actuales
  const exportToExcel = async () => {
    try {
      setExporting(true);
      toast.loading('Generando Excel...', { id: 'excel-prod' });

      const params = { skip: 0, limit: 10000 };
      if (searchTerm) params.search = searchTerm;
      if (selectedWarehouse) params.almacen_id = selectedWarehouse;
      if (selectedCategory) params.categoria = selectedCategory;

      const res = await itemService.getPaginated(params);
      const allItems = res.data.data || [];

      if (allItems.length === 0) {
        toast.error('No hay productos para exportar con estos filtros', { id: 'excel-prod' });
        return;
      }

      const XLSX = await import('xlsx');

      const rows = allItems.map(item => ({
        'Código': item.codigo || '',
        'Producto': item.nombre || '',
        'Categoría': item.categoria || '',
        'Stock': item.stock ?? 0,
        'Unidad': item.unidad_medida || '',
        'Precio': item.precio ?? 0,
        'Almacén': item.almacen_nombre || 'N/A',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Productos');
      XLSX.writeFile(wb, `productos_${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success(`✅ Exportados ${allItems.length} productos`, { id: 'excel-prod' });
    } catch (e) {
      console.error(e);
      toast.error('❌ Error al exportar', { id: 'excel-prod' });
    } finally {
      setExporting(false);
    }
  };

  const handleRowClick = (item) => {
    setSelectedItem(item);
    setShowActionsModal(true);
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const sortedItems = [...items].sort((a, b) => {
    if (!sortField) return 0;
    
    let aVal = a[sortField];
    let bVal = b[sortField];

    if (aVal === null || aVal === undefined) aVal = '';
    if (bVal === null || bVal === undefined) bVal = '';

    if (typeof aVal === 'string') {
      return sortOrder === 'asc' 
        ? aVal.localeCompare(bVal) 
        : bVal.localeCompare(aVal);
    }
    return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
  });

  const renderSortIcon = (field) => {
    if (sortField !== field) return null;
    return sortOrder === 'asc' 
      ? <FiArrowUp className="w-3 h-3 inline ml-1" /> 
      : <FiArrowDown className="w-3 h-3 inline ml-1" />;
  };

  const handleCreateClick = () => {
    setFormData({
      nombre: '',
      codigo: '',
      descripcion: '',
      categoria: '',
      stock: '',
      stock_minimo: '',
      precio: '',
      precio_costo: '',
      unidad_medida: '',
      ubicacion: '',
      almacen_id: ''
    });
    
    setSelectedItem(null);
    setIsCreating(true);
    setShowEditModal(true);
  };

  const handleEdit = (item) => {
    if (!canEdit()) {
      toast.error('❌ No tienes permisos para editar productos');
      return;
    }
    setSelectedItem(item);
    setFormData({
      nombre: item.nombre || '',
      codigo: item.codigo || '',
      descripcion: item.descripcion || '',
      categoria: item.categoria || '',
      stock: item.stock || '',
      stock_minimo: item.stock_minimo || '',
      precio: item.precio || '',
      precio_costo: item.precio_costo || '',
      unidad_medida: item.unidad_medida || '',
      ubicacion: item.ubicacion || '',
      almacen_id: item.almacen_id || ''
    });
    setIsCreating(false);
    setShowActionsModal(false);
    setShowEditModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    
    try {
      const dataToSave = {
        ...formData,
        stock: parseFloat(formData.stock) || 0,
        stock_minimo: parseFloat(formData.stock_minimo) || 0,
        precio: parseFloat(formData.precio) || 0,
        precio_costo: parseFloat(formData.precio_costo) || 0,
        almacen_id: formData.almacen_id ? parseInt(formData.almacen_id) : null
      };
      
      if (isCreating) {
        await itemService.create(dataToSave);
        toast.success('✅ Producto creado correctamente');
      } else {
        await itemService.update(selectedItem.id, dataToSave);
        toast.success(t('products.saveSuccess'));
      }
      
      setShowEditModal(false);
      setIsCreating(false);
      setSelectedItem(null);
      fetchItems();
      fetchCategorias();
    } catch (error) {
      console.error('Error al guardar:', error);
      if (error.response?.status === 400) {
        toast.error('❌ El código ya existe o los datos son inválidos');
      } else {
        toast.error(isCreating ? '❌ Error al crear producto' : t('products.saveError'));
      }
    }
  };

  const handleDelete = async (id) => {
    if (!canDelete()) {
      toast.error('❌ Solo los administradores pueden eliminar productos');
      return;
    }
    if (confirm(t('products.confirmDelete'))) {
      try {
        await itemService.delete(id);
        toast.success(t('products.deleteSuccess'));
        setShowActionsModal(false);
        fetchItems();
        fetchCategorias();
      } catch (error) {
        toast.error(t('products.deleteError'));
      }
    }
  };

  const goToPage = (page) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    let start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    let end = Math.min(totalPages, start + maxVisible - 1);
    if (end - start + 1 < maxVisible) start = Math.max(1, end - maxVisible + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  if (loading && items.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-gray-400 animate-pulse">{t('products.loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-display font-bold neon-text-blue">
            {t('products.title')}
          </h1>
          <p className="text-gray-400 mt-1">
            {t('products.subtitle')} — <span className="text-neon-green font-semibold">{totalItems.toLocaleString()} productos</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleCreateClick}
            className="btn-neon text-white flex items-center gap-2 px-4 py-2"
          >
            <FiPlus className="w-4 h-4" />
            Nuevo Producto
          </button>
          
          <button
            onClick={exportToExcel}
            disabled={exporting}
            className="btn-glass text-white flex items-center gap-2 px-4 py-2 disabled:opacity-50"
            title="Exportar Excel respetando filtros"
          >
            {exporting ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <FiDownload className="w-4 h-4" />
            )}
            Excel
          </button>

          <button
            onClick={fetchItems}
            className="btn-glass text-white flex items-center gap-2 px-4 py-2"
          >
            <FiRefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {t('products.refresh')}
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="glass rounded-2xl p-4 mb-6 border border-white/5">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 min-w-[200px] relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
            <input
              type="text"
              placeholder={t('products.search')}
              value={searchTerm}
              onChange={(e) => handleFilterChange(setSearchTerm)(e.target.value)}
              className="input-glass pl-10 pr-10 w-full"
            />
            {searchTerm && (
              <button
                onClick={() => handleFilterChange(setSearchTerm)('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
              >
                <FiX className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedWarehouse}
            onChange={(e) => handleFilterChange(setSelectedWarehouse)(e.target.value)}
            className="input-glass px-3 py-2 min-w-[180px]"
          >
            <option value="">{t('products.allWarehouses')}</option>
            {warehouses.map(w => (
              <option key={w.id} value={w.id}>{w.nombre}</option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => handleFilterChange(setSelectedCategory)(e.target.value)}
            className="input-glass px-3 py-2 min-w-[180px]"
          >
            <option value="">Todas las categorías</option>
            {categorias.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <button
            onClick={handleClearFilters}
            className="px-4 py-2 rounded-xl glass text-gray-400 hover:text-white flex items-center gap-2"
          >
            <FiFilter className="w-4 h-4" />
            {t('products.clear')}
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-x-auto glass rounded-2xl border border-white/5">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-white/10 bg-white/5">
              <th 
                className="px-3 py-3 text-xs text-gray-400 uppercase cursor-pointer hover:text-white transition-colors"
                onClick={() => handleSort('codigo')}
              >
                {t('products.code')} {renderSortIcon('codigo')}
              </th>
              <th 
                className="px-3 py-3 text-xs text-gray-400 uppercase cursor-pointer hover:text-white transition-colors"
                onClick={() => handleSort('nombre')}
              >
                Producto {renderSortIcon('nombre')}
              </th>
              <th 
                className="px-3 py-3 text-xs text-gray-400 uppercase cursor-pointer hover:text-white transition-colors hidden md:table-cell"
                onClick={() => handleSort('categoria')}
              >
                {t('products.category')} {renderSortIcon('categoria')}
              </th>
              <th 
                className="px-3 py-3 text-xs text-gray-400 uppercase cursor-pointer hover:text-white transition-colors"
                onClick={() => handleSort('stock')}
              >
                {t('products.stock')} {renderSortIcon('stock')}
              </th>
              <th className="px-3 py-3 text-xs text-gray-400 uppercase">
                Unidad
              </th>
              <th 
                className="px-3 py-3 text-xs text-gray-400 uppercase cursor-pointer hover:text-white transition-colors hidden sm:table-cell"
                onClick={() => handleSort('precio')}
              >
                {t('products.price')} {renderSortIcon('precio')}
              </th>
              <th className="px-3 py-3 text-xs text-gray-400 uppercase">
                {t('products.warehouse')}
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                  <FiBox className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                  {t('products.noProducts')}
                </td>
              </tr>
            ) : (
              sortedItems.map((item) => (
                <tr 
                  key={item.id} 
                  className="border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer"
                  onClick={() => handleRowClick(item)}
                >
                  <td className="px-3 py-3 text-gray-400 font-mono text-xs whitespace-nowrap">{item.codigo}</td>
                  <td className="px-3 py-3 text-white text-sm max-w-[280px]">
                    <div className="font-medium break-words" title={item.nombre}>{item.nombre}</div>
                    {item.descripcion && item.descripcion !== item.nombre && (
                      <div className="text-gray-400 text-xs mt-0.5 break-words" title={item.descripcion}>{item.descripcion}</div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-gray-400 text-sm hidden md:table-cell whitespace-nowrap">{item.categoria}</td>
                  <td className="px-3 py-3 text-white text-sm">{item.stock}</td>
                  <td className="px-3 py-3 text-gray-400 text-sm whitespace-nowrap">
                    {item.unidad_medida || '—'}
                  </td>
                  <td className="px-3 py-3 text-neon-green hidden sm:table-cell text-sm whitespace-nowrap">
                    S/ {Number(item.precio || 0).toFixed(2)}
                  </td>
                  <td className="px-3 py-3 text-gray-400 text-sm whitespace-nowrap">
                    {item.almacen_nombre || 'N/A'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      <div className="flex flex-col md:flex-row items-center justify-between mt-6 gap-4">
        <div className="text-sm text-gray-400">
          Mostrando <span className="text-white font-semibold">{items.length}</span> de{' '}
          <span className="text-white font-semibold">{totalItems.toLocaleString()}</span> productos
          {' '}(página {currentPage} de {totalPages})
        </div>
        
        <div className="flex items-center gap-1">
          <button onClick={() => goToPage(1)} disabled={currentPage === 1} className="px-2 py-2 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30">
            <FiChevronsLeft className="w-4 h-4" />
          </button>
          <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="px-3 py-2 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30">
            <FiChevronLeft className="w-4 h-4" />
          </button>
          {getPageNumbers().map(page => (
            <button key={page} onClick={() => goToPage(page)} className={`px-3 py-2 rounded-lg transition-all ${page === currentPage ? 'bg-neon-blue text-white font-semibold' : 'glass text-gray-400 hover:text-white'}`}>
              {page}
            </button>
          ))}
          <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} className="px-3 py-2 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30">
            <FiChevronRight className="w-4 h-4" />
          </button>
          <button onClick={() => goToPage(totalPages)} disabled={currentPage === totalPages} className="px-2 py-2 rounded-lg glass text-gray-400 hover:text-white disabled:opacity-30">
            <FiChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Modal de opciones */}
      {showActionsModal && selectedItem && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass rounded-2xl w-full max-w-sm p-6 border border-white/10">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <FiBox className="w-5 h-5 text-neon-blue" />
                <span className="truncate" title={selectedItem.nombre}>{selectedItem.nombre}</span>
              </h2>
              <button onClick={() => setShowActionsModal(false)} className="p-2 rounded-lg text-gray-400 hover:text-white">
                <FiX className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-2">
              {canEdit() && (
                <button onClick={() => handleEdit(selectedItem)} className="w-full px-4 py-3 rounded-xl bg-blue-600/20 text-blue-400 hover:bg-blue-600/40 transition-colors flex items-center gap-2">
                  <FiEdit2 className="w-5 h-5" />
                  {t('products.edit')}
                </button>
              )}
              {canDelete() && (
                <button onClick={() => handleDelete(selectedItem.id)} className="w-full px-4 py-3 rounded-xl bg-red-600/20 text-red-400 hover:bg-red-600/40 transition-colors flex items-center gap-2">
                  <FiTrash2 className="w-5 h-5" />
                  {t('products.delete')}
                </button>
              )}
              {!canEdit() && !canDelete() && (
                <div className="text-center text-gray-400 text-sm py-4">
                  <FiEye className="w-8 h-8 mx-auto mb-2 text-gray-600" />
                  Solo tienes permisos de visualización
                </div>
              )}
            </div>
            
            <div className="mt-4 text-xs text-gray-500">
              {t('products.code')}: {selectedItem.codigo}
            </div>
          </div>
        </div>
      )}

      {/* Modal de edición/creación */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass rounded-2xl w-full max-w-2xl p-6 border border-white/10 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-white">
                {isCreating ? 'Nuevo Producto' : t('products.edit')}
              </h2>
              <button 
                onClick={() => {
                  setShowEditModal(false);
                  setIsCreating(false);
                  setSelectedItem(null);
                }} 
                className="p-2 rounded-lg text-gray-400 hover:text-white"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-400 mb-1">{t('products.name')} *</label>
                <input type="text" value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} className="input-glass w-full" required />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.code')} *</label>
                <input type="text" value={formData.codigo} onChange={(e) => setFormData({ ...formData, codigo: e.target.value })} className="input-glass w-full" required />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.category')}</label>
                <input type="text" value={formData.categoria} onChange={(e) => setFormData({ ...formData, categoria: e.target.value })} className="input-glass w-full" list="categorias-list" />
                <datalist id="categorias-list">
                  {categorias.map(cat => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm text-gray-400 mb-1">{t('products.description')}</label>
                <input type="text" value={formData.descripcion} onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })} className="input-glass w-full" />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.stock')}</label>
                <input type="number" value={formData.stock} onChange={(e) => setFormData({ ...formData, stock: e.target.value })} className="input-glass w-full" />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.stockMin')}</label>
                <input type="number" value={formData.stock_minimo} onChange={(e) => setFormData({ ...formData, stock_minimo: e.target.value })} className="input-glass w-full" />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.price')}</label>
                <input type="number" step="0.01" value={formData.precio} onChange={(e) => setFormData({ ...formData, precio: e.target.value })} className="input-glass w-full" />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.costPrice')}</label>
                <input type="number" step="0.01" value={formData.precio_costo} onChange={(e) => setFormData({ ...formData, precio_costo: e.target.value })} className="input-glass w-full" />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.unit')}</label>
                <input type="text" value={formData.unidad_medida} onChange={(e) => setFormData({ ...formData, unidad_medida: e.target.value })} className="input-glass w-full" />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">{t('products.location')}</label>
                <input type="text" value={formData.ubicacion} onChange={(e) => setFormData({ ...formData, ubicacion: e.target.value })} className="input-glass w-full" />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm text-gray-400 mb-1">{t('products.warehouse')}</label>
                <select value={formData.almacen_id} onChange={(e) => setFormData({ ...formData, almacen_id: e.target.value })} className="input-glass w-full">
                  <option value="">{t('products.noWarehouse')}</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 flex gap-3 pt-4">
                <button type="submit" className="btn-neon text-white flex-1 py-2 flex items-center justify-center gap-2">
                  {isCreating ? <FiPlus className="w-4 h-4" /> : <FiRefreshCw className="w-4 h-4" />}
                  {isCreating ? 'Crear Producto' : t('products.save')}
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    setShowEditModal(false);
                    setIsCreating(false);
                    setSelectedItem(null);
                  }} 
                  className="btn-glass text-white flex-1 py-2 flex items-center justify-center gap-2"
                >
                  <FiX className="w-4 h-4" />
                  {t('products.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
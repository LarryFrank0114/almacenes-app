import { FiDownload } from 'react-icons/fi';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { itemService } from '../../services/api'; // Ajusta la ruta si es necesario

export default function WarehouseCard({ warehouse }) {
  
  const handleDownloadStock = async (e) => {
    e.stopPropagation(); // Evita que se abra otra acción si la tarjeta es clickeable

    try {
      toast.loading('Generando Excel...', { id: 'excel-warehouse' });

      // 1. Traer todos los items de este almacén
      const res = await itemService.getAll({ 
        almacen_id: warehouse.id, 
        limit: 10000 // Límite alto para traer todo
      });
      
      const items = Array.isArray(res.data) ? res.data : (res.data?.data || []);

      if (items.length === 0) {
        toast.error('No hay productos en este almacén', { id: 'excel-warehouse' });
        return;
      }

      // 2. Formatear los datos para Excel
      const dataToExport = items.map((item) => ({
        'Código': item.codigo,
        'Producto': item.nombre,
        'Categoría': item.categoria || '—',
        'Descripción': item.descripcion || '—',
        'Stock': item.stock,
        'Unidad': item.unidad_medida || 'und',
        'Precio S/': Number(item.precio || 0).toFixed(2),
        'Ubicación': item.ubicacion || '—',
      }));

      // 3. Crear el libro de Excel
      const ws = XLSX.utils.json_to_sheet(dataToExport);
      ws['!cols'] = [
        { wch: 15 }, { wch: 40 }, { wch: 20 }, { wch: 30 },
        { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 20 }
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Stock');

      // 4. Descargar con el nombre del almacén
      const fecha = new Date().toISOString().split('T')[0];
      const nombreArchivo = `Stock_${warehouse.nombre.replace(/\s+/g, '_')}_${fecha}.xlsx`;
      XLSX.writeFile(wb, nombreArchivo);

      toast.success(`✅ Excel de "${warehouse.nombre}" generado`, { id: 'excel-warehouse' });
    } catch (error) {
      console.error('Error al descargar stock:', error);
      toast.error('❌ Error al generar el Excel', { id: 'excel-warehouse' });
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">{warehouse.nombre}</h3>
          <p className="text-sm text-gray-500">{warehouse.distrito}</p>
          <p className="text-sm text-gray-500 mt-1">{warehouse.direccion}</p>
        </div>
        <span className="bg-blue-50 text-blue-600 text-xs px-2 py-1 rounded-full">
          {warehouse.items?.length || 0} items
        </span>
      </div>
      
      <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center">
        <div>
          <p className="text-sm text-gray-600">👤 {warehouse.encargado_nombre}</p>
          <p className="text-sm text-gray-600">📞 {warehouse.encargado_telefono}</p>
        </div>
        
        {/* ✅ NUEVO BOTÓN DE DESCARGA */}
        <button
          onClick={handleDownloadStock}
          className="flex items-center gap-1 px-3 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors text-sm font-medium"
          title="Descargar stock en Excel"
        >
          <FiDownload className="w-4 h-4" />
          Stock
        </button>
      </div>
    </div>
  );
}
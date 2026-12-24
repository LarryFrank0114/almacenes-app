import axios from 'axios';

const API_URL = 'https://almacenes-app-production.up.railway.app';

const api = axios.create({
  baseURL: API_URL,
});

// ✅ Interceptor para forzar HTTPS y enviar email del usuario
api.interceptors.request.use(
  (config) => {
    if (config.baseURL && config.baseURL.startsWith('http://')) {
      config.baseURL = config.baseURL.replace('http://', 'https://');
    }
    if (config.url && config.url.startsWith('http://')) {
      config.url = config.url.replace('http://', 'https://');
    }

    if (typeof window !== 'undefined') {
      try {
        const authData = localStorage.getItem('sb-voiarysvrncxnyegsitm-auth-token');
        if (authData) {
          const parsed = JSON.parse(authData);
          if (parsed?.user?.email) {
            config.headers['X-User-Email'] = parsed.user.email;
          }
        }

        if (!config.headers['X-User-Email']) {
          const userStr = localStorage.getItem('user');
          if (userStr) {
            const user = JSON.parse(userStr);
            if (user?.email) {
              config.headers['X-User-Email'] = user.email;
            }
          }
        }
      } catch (e) {}
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const warehouseService = {
  getAll: () => api.get('/almacenes/'),
  getById: (id) => api.get(`/almacenes/${id}/`),
  create: (data) => api.post('/almacenes/', data),
  update: (id, data) => api.put(`/almacenes/${id}/`, data),
  delete: (id) => api.delete(`/almacenes/${id}/`),
};

export const itemService = {
  getPaginated: (params) => api.get('/items/', { params }),
  getAll: (params) => api.get('/items/', { params }),
  getById: (id) => api.get(`/items/${id}/`),
  create: (data) => api.post('/items/', data),
  update: (id, data) => api.put(`/items/${id}/`, data),
  delete: (id) => api.delete(`/items/${id}/`),
  updateStock: (id, cantidad) => api.patch(`/items/${id}/stock`, null, { params: { cantidad } }),
  getStats: () => api.get('/items/stats/count'),
  previewBulkUpdate: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/items/preview-bulk-update', formData, {
      headers: { 'Content-Type': undefined }
    });
  },
  applyBulkUpdate: (cambios) => api.post('/items/apply-bulk-update', cambios),
};

export const movimientoService = {
  getAll: (params) => api.get('/movimientos/', { params }),
  getById: (id) => api.get(`/movimientos/${id}/`),
  create: (data) => api.post('/movimientos/', data),
  update: (id, data) => api.put(`/movimientos/${id}/`, data),
  delete: (id) => api.delete(`/movimientos/${id}/`),
};

export const auditService = {
  getAll: (params) => api.get('/audit-log/', { params }),
  getStats: () => api.get('/audit-log/stats'),
  getItemHistory: (itemId) => api.get(`/audit-log/item/${itemId}`),
};

export const configuracionService = {
  get: () => api.get('/configuracion/'),
  update: (data) => api.put('/configuracion/', data),
  updateLogo: (logo_url) => api.patch('/configuracion/logo', null, { params: { logo_url } }),
};

// ✅ SERVICIOS DE JARVIS (Texto + Whisper)
export const jarvisService = {
  parseCommand: (text) => api.post('/api/jarvis/parse-command', { text }),
  transcribeAudio: (audioBlob) => {
    const formData = new FormData();
    formData.append('file', audioBlob, 'audio.webm');
    return api.post('/api/jarvis/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
};

// ============================================
// ✅ NUEVO: CUADRILLAS
// ============================================
export const cuadrillaService = {
  getAll: (params = {}) => api.get('/cuadrillas/', { params }),
  getById: (id) => api.get(`/cuadrillas/${id}`),
  create: (data) => api.post('/cuadrillas/', data),
  update: (id, data) => api.put(`/cuadrillas/${id}`, data),
  delete: (id) => api.delete(`/cuadrillas/${id}`),
  autocomplete: (params = {}) => api.get('/cuadrillas/autocomplete', { params }),
  stats: () => api.get('/cuadrillas/stats/summary'),
  importExcel: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post('/cuadrillas/import-excel', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// ============================================
// ✅ NUEVO: TOPES SUPERVISOR
// ============================================
export const topeService = {
  getAll: (params = {}) => api.get('/topes-supervisor/', { params }),
  getSupervisores: () => api.get('/topes-supervisor/supervisores'),
  create: (data) => api.post('/topes-supervisor/', data),
  update: (id, data) => api.put(`/topes-supervisor/${id}`, data),
  delete: (id) => api.delete(`/topes-supervisor/${id}`),
};

// ============================================
// ✅ NUEVO: REPORTES (Diario por Supervisor)
// ============================================
export const reporteService = {
  diarioSupervisor: (params = {}) => api.get('/reportes/diario-supervisor', { params }),
};

export default api;
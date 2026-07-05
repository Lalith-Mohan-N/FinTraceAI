// Lightweight API client to replace Base44 SDK usage.
// Uses `VITE_API_BASE_URL` (set to the API server URL) or falls back to http://localhost:3001
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

async function request(path, options = {}) {
  const url = API_BASE + path;
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`API request failed: ${res.status} ${res.statusText} - ${text}`);
    err.status = res.status;
    throw err;
  }
  // try parse json, otherwise return text
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return res.json();
  return res.text();
}

export const apiClient = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) => request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  del: (path) => request(path, { method: 'DELETE' })
};

export default apiClient;

const buildQueryString = (filters = {}, sort = '', limit = 100) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      params.append(key, value);
    }
  });
  if (sort) params.append('_sort', sort.replace('-', ''));
  if (limit) params.append('limit', limit);
  const q = params.toString();
  return q ? `?${q}` : '';
};

// Compatibility shim to replace limited parts of the original Base44 SDK used by the frontend.
export const base44 = {
  auth: {
    me: async () => {
      try { return await apiClient.get('/users/1'); } catch (e) { throw e; }
    },
    resetPasswordRequest: async (email) => {
      try {
        await apiClient.post('/password_reset_requests', { email, createdAt: new Date().toISOString() });
        return { success: true };
      } catch (e) { throw e; }
    },
    logout: () => {},
    redirectToLogin: () => { window.location.href = '/login'; }
  },
  integrations: {
    Core: {
      UploadFile: async ({ file }) => {
        const formData = new FormData();
        formData.append('file', file);
        const url = API_BASE + '/api/v1/upload';
        const res = await fetch(url, { method: 'POST', body: formData });
        if (!res.ok) throw new Error('Upload failed');
        return await res.json();
      },
      ExtractDataFromUploadedFile: async ({ file_url, json_schema }) => {
        return await apiClient.post('/api/v1/upload/extract', { file_url, json_schema });
      },
      InvokeLLM: async ({ prompt, response_json_schema }) => {
        // Stub: LLM integration not available in local dev. Return empty to skip gracefully.
        console.warn('InvokeLLM stub called — no LLM backend configured');
        return null;
      }
    }
  },
  entities: {
    Investigation: {
      list: async (sort = '-created_date', limit = 100) => {
        const q = buildQueryString({}, sort, limit);
        try { return await apiClient.get(`/api/v1/investigations${q}`); } catch (e) { return []; }
      },
      create: async (data) => apiClient.post('/api/v1/investigations', data),
      update: async (id, data) => apiClient.put(`/api/v1/investigations/${id}`, data),
      get: async (id) => apiClient.get(`/api/v1/investigations/${id}`)
    },
    Statement: {
      filter: async (filters, sort = 'created_date', limit = 100) => {
        const q = buildQueryString(filters, sort, limit);
        try { return await apiClient.get(`/api/v1/statements${q}`); } catch (e) { return []; }
      },
      create: async (data) => apiClient.post('/api/v1/statements', data),
      update: async (id, data) => apiClient.put(`/api/v1/statements/${id}`, data)
    },
    Transaction: {
      filter: async (filters, sort = 'date', limit = 2000) => {
        const q = buildQueryString(filters, sort, limit);
        try { return await apiClient.get(`/api/v1/transactions${q}`); } catch (e) { return []; }
      },
      bulkCreate: async (data) => apiClient.post('/api/v1/transactions/bulk', data)
    },
    Alert: {
      list: async (sort = '-created_date', limit = 100) => {
        const q = buildQueryString({}, sort, limit);
        try { return await apiClient.get(`/api/v1/alerts${q}`); } catch (e) { return []; }
      },
      filter: async (filters, sort = '-created_date', limit = 2000) => {
        const q = buildQueryString(filters, sort, limit);
        try { return await apiClient.get(`/api/v1/alerts${q}`); } catch (e) { return []; }
      },
      bulkCreate: async (data) => apiClient.post('/api/v1/alerts/bulk', data)
    },
    InvestigationEntity: {
      list: async (sort = '-risk_score', limit = 100) => {
        const q = buildQueryString({}, sort, limit);
        try { return await apiClient.get(`/api/v1/investigation_entities${q}`); } catch (e) { return []; }
      },
      filter: async (filters, sort = '-risk_score', limit = 500) => {
        const q = buildQueryString(filters, sort, limit);
        try { return await apiClient.get(`/api/v1/investigation_entities${q}`); } catch (e) { return []; }
      },
      bulkCreate: async (data) => apiClient.post('/api/v1/investigation_entities/bulk', data)
    },
    Report: {
      create: async (data) => {
        try { return await apiClient.post('/api/v1/reports', data); }
        catch (e) { console.warn('Report save skipped:', e.message); return { id: 'local', ...data }; }
      }
    }
  }
};

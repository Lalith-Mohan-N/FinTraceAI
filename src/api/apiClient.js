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

// Compatibility shim to replace limited parts of the original Base44 SDK used by the frontend.
export const base44 = {
  auth: {
    me: async () => {
      try {
        return await apiClient.get('/users/1');
      } catch (e) {
        throw e;
      }
    },
    resetPasswordRequest: async (email) => {
      try {
        await apiClient.post('/password_reset_requests', { email, createdAt: new Date().toISOString() });
        return { success: true };
      } catch (e) {
        throw e;
      }
    },
    logout: () => {},
    redirectToLogin: () => { window.location.href = '/login'; }
  },
  entities: {
    Investigation: {
      list: async (sort = '-created_date', limit = 100) => {
        const params = [];
        if (sort) params.push('_sort=' + sort.replace('-', ''));
        if (limit) params.push('_limit=' + limit);
        const q = params.length ? `?${params.join('&')}` : '';
        try {
          return await apiClient.get(`/investigations${q}`);
        } catch (e) {
          return [];
        }
      }
    },
    Alert: {
      list: async (_sort = '-created_date', limit = 100) => {
        try {
          return await apiClient.get(`/alerts?_limit=${limit}`);
        } catch (e) {
          return [];
        }
      }
    },
    InvestigationEntity: {
      list: async (_sort = '-risk_score', limit = 100) => {
        try {
          return await apiClient.get(`/investigation_entities?_limit=${limit}`);
        } catch (e) {
          return [];
        }
      }
    }
  }
};

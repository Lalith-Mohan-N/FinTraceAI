const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api/v1';

/**
 * FinTraceAI API Client
 * Real API client for the FinTraceAI backend
 */

class FinTraceClient {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const token = localStorage.getItem('access_token');
    
    const headers = {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` }),
      ...options.headers,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'An error occurred' }));
      throw new Error(error.detail || 'Request failed');
    }

    return response.json();
  }

  // Investigations
  async getInvestigations() {
    return this.request('/investigations');
  }

  async getInvestigation(id) {
    return this.request(`/investigations/${id}`);
  }

  async createInvestigation(data) {
    return this.request('/investigations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateInvestigation(id, data) {
    return this.request(`/investigations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteInvestigation(id) {
    return this.request(`/investigations/${id}`, {
      method: 'DELETE',
    });
  }

  // Transactions
  async getTransactions(investigationId, params = {}) {
    const queryString = new URLSearchParams(params).toString();
    return this.request(`/transactions?investigation_id=${investigationId}&${queryString}`);
  }

  async getTransaction(id) {
    return this.request(`/transactions/${id}`);
  }

  async createTransaction(data) {
    return this.request('/transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateTransaction(id, data) {
    return this.request(`/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async getSuspiciousTransactions(investigationId) {
    return this.request(`/transactions/investigation/${investigationId}/suspicious`);
  }

  // Alerts
  async getAlerts(investigationId, params = {}) {
    const queryString = new URLSearchParams(params).toString();
    return this.request(`/alerts?investigation_id=${investigationId}&${queryString}`);
  }

  async getAlert(id) {
    return this.request(`/alerts/${id}`);
  }

  async createAlert(data) {
    return this.request('/alerts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAlert(id, data) {
    return this.request(`/alerts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async getAlertSummary(investigationId) {
    return this.request(`/alerts/investigation/${investigationId}/summary`);
  }

  // Query System
  async askQuestion(investigationId, question, queryType = null) {
    return this.request(`/query/investigations/${investigationId}/ask`, {
      method: 'POST',
      body: JSON.stringify({
        question,
        query_type: queryType,
      }),
    });
  }

  async getQueryHistory(investigationId, limit = 50) {
    return this.request(`/query/investigations/${investigationId}/history?limit=${limit}`);
  }

  async submitFeedback(queryId, helpful, feedback = null) {
    return this.request(`/query/queries/${queryId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ helpful, feedback }),
    });
  }

  async getQuerySuggestions(investigationId) {
    return this.request(`/query/investigations/${investigationId}/suggestions`);
  }
}

// Create singleton instance
const fintraceClient = new FinTraceClient();

export default fintraceClient;

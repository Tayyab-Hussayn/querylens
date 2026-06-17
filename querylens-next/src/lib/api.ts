/**
 * API Module — all fetch() calls to the Python Flask backend.
 * Base URL is the Flask dev server on port 5000.
 */
import { useConnectionStore } from '@/lib/store';

const BASE_URL = 'http://localhost:5000';
const SLOW_REQUEST_MS = 30000;

export interface ConnectionConfig {
  db_type: string;
  host: string;
  port: number;
  database: string;
  user: string;
  password?: string;
}

export interface QueryResult {
  type: 'select' | 'modify' | 'error';
  columns?: string[];
  rows?: any[];
  row_count?: number;
  affected_rows?: number;
  status?: string;
  message?: string;
}

async function safeFetch(url: string, options: RequestInit = {}) {
  let slowTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    if (typeof window !== 'undefined') {
      slowTimer = setTimeout(() => {
        window.dispatchEvent(new CustomEvent('querylens:slow-request'));
      }, SLOW_REQUEST_MS);
    }

    const response = await fetch(url, options);
    if (slowTimer) clearTimeout(slowTimer);

    const text = await response.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text || response.statusText };
    }

    const errorMessage = data.error || data.message || response.statusText || `HTTP ${response.status}`;
    if (
      (response.status === 500 || response.status === 503 || response.status === 401)
      && typeof errorMessage === 'string'
      && errorMessage.includes('No active database connection')
    ) {
      if (typeof window !== 'undefined') {
        useConnectionStore.getState().resetConnection();
        window.dispatchEvent(new CustomEvent('querylens:disconnected'));
      }
      throw new Error('Database connection lost. Please reconnect.');
    }

    if (!response.ok) {
      throw new Error(errorMessage);
    }

    return data;
  } catch (error: any) {
    if (slowTimer) clearTimeout(slowTimer);
    if (error instanceof TypeError && error.message === 'Failed to fetch') {
      if (typeof window !== 'undefined') {
        useConnectionStore.getState().resetConnection();
        window.dispatchEvent(new CustomEvent('querylens:disconnected'));
      }
      throw new Error('Cannot reach backend server. Is Flask running on port 5000?');
    }
    throw error;
  }
}

export const API = {
  async request(endpoint: string, options: RequestInit = {}) {
    const url = `${BASE_URL}${endpoint}`;
    const defaultHeaders = { 'Content-Type': 'application/json' };
    const mergedOptions = {
      ...options,
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
    };

    try {
      return await safeFetch(url, mergedOptions);
    } catch (error: any) {
      console.error(`API ${options.method || 'GET'} ${endpoint} failed:`, error);
      throw error;
    }
  },

  // Connection
  connect(config: ConnectionConfig) {
    return this.request('/api/connect', {
      method: 'POST',
      body: JSON.stringify(config),
    });
  },

  disconnect() {
    return this.request('/api/disconnect', { method: 'POST' });
  },

  getStatus() {
    return this.request('/api/status');
  },

  // Schema
  getTables() {
    return this.request('/api/tables');
  },

  getTableColumns(tableName: string) {
    return this.request(`/api/tables/${encodeURIComponent(tableName)}/columns`);
  },

  // Data
  getTableData(tableName: string, params: Record<string, any> = {}) {
    const queryString = new URLSearchParams(params).toString();
    const suffix = queryString ? `?${queryString}` : '';
    return this.request(`/api/tables/${encodeURIComponent(tableName)}/rows${suffix}`);
  },

  insertRow(tableName: string, data: Record<string, any>) {
    return this.request(`/api/tables/${encodeURIComponent(tableName)}/rows`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateRow(tableName: string, id: any, data: Record<string, any>, idColumn = 'id') {
    return this.request(`/api/tables/${encodeURIComponent(tableName)}/rows/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        data,
        id_column: idColumn,
      }),
    });
  },

  deleteRow(tableName: string, id: any, idColumn = 'id') {
    return this.request(`/api/tables/${encodeURIComponent(tableName)}/rows/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({
        id_column: idColumn,
      }),
    });
  },

  // Raw SQL
  executeQuery(sql: string, signal?: AbortSignal): Promise<QueryResult> {
    return this.request('/api/query', {
      method: 'POST',
      body: JSON.stringify({ sql }),
      signal,
    });
  },

  // Discovery
  getEngines() {
    return this.request('/api/discovery/engines');
  },

  getDatabases(engine: string) {
    return this.request(`/api/discovery/databases?engine=${encodeURIComponent(engine)}`);
  },

  getDefaults(engine: string, database: string) {
    return this.request(`/api/discovery/defaults?engine=${encodeURIComponent(engine)}&database=${encodeURIComponent(database)}`);
  },

  saveSavedConnection(config: Record<string, any>) {
    return this.request('/api/connections/save', {
      method: 'POST',
      body: JSON.stringify(config),
    });
  },
};

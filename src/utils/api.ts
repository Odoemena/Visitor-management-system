import { projectId, publicAnonKey } from './supabase/info';

const API_BASE_URL = `https://${projectId}.supabase.co/functions/v1/server`;

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    // Build URL robustly regardless of leading/trailing slashes
    const url = `${API_BASE_URL.replace(/\/+$/,'')}/${endpoint.replace(/^\/+/, '')}`;

    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${publicAnonKey}`,
        apikey: publicAnonKey,
        ...options.headers,
      },
    });

    // Handle 204 No Content safely
    if (response.status === 204) {
      if (!response.ok) {
        return { success: false, error: `Request failed with ${response.status}` };
      }
      return { success: true } as ApiResponse<T>;
    }

    // Read as text first to avoid JSON parse errors on non-JSON bodies
    const text = await response.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (e) {
      parsed = null;
    }

    if (!response.ok) {
      console.error(`API Error [${endpoint}] (${response.status}):`, parsed || text);
      const msg = (parsed && (parsed.error || parsed.message)) || text || `Request failed with ${response.status}`;
      return { success: false, error: msg };
    }

    // If backend already returns { success, ... }, pass through
    if (parsed && typeof parsed === 'object' && 'success' in parsed) {
      return parsed as ApiResponse<T>;
    }

    // Otherwise wrap as success payload
    return { success: true, data: parsed as T };
  } catch (error) {
    console.error(`Network Error [${endpoint}]:`, error);
    return { success: false, error: String(error) };
  }
}

// Visit Types API
export const visitTypesApi = {
  getAll: () => apiRequest('/visit-types'),
  create: (data: any) => apiRequest('/visit-types', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
};

// Users API
export const usersApi = {
  create: (data: any) => apiRequest('/users', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  getStaff: () => apiRequest('/users/staff'),
  getByRole: (role?: string) => apiRequest(`/users${role ? `?role=${role}` : ''}`),
  getByEmail: (email: string) => apiRequest(`/users/by-email/${email}`),
};

// Visitors API
export const visitorsApi = {
  create: (data: any) => apiRequest('/visitors', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
};

// Visits API
export const visitsApi = {
  create: (data: any) =>
    apiRequest('/visits', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getAll: (filters?: {
    status?: string;
    date?: string;
    visit_type?: string;
    host_id?: string;
    visitType?: string;
    staffId?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);

    const visitType = filters?.visitType ?? filters?.visit_type;
    if (visitType) params.append('visitType', visitType);

    const staffId = filters?.staffId ?? filters?.host_id;
    if (staffId) params.append('staffId', staffId);

    let startDate = filters?.startDate;
    let endDate = filters?.endDate;

    if (filters?.date && !startDate && !endDate) {
      const start = new Date(`${filters.date}T00:00:00`);
      const end = new Date(`${filters.date}T23:59:59.999`);
      if (!Number.isNaN(start.getTime())) startDate = start.toISOString();
      if (!Number.isNaN(end.getTime())) endDate = end.toISOString();
    }

    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    const query = params.toString();
    return apiRequest(`/visits${query ? `?${query}` : ''}`);
  },
  getById: (id: string) => apiRequest(`/visits/${id}`),
  approve: (id: string, data: { approver_id: string; notes?: string }) =>
    apiRequest(`/visits/${id}/approve`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  reject: (id: string, data: { approver_id: string; reason: string }) =>
    apiRequest(`/visits/${id}/reject`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  sign: (id: string, signature: string) =>
    apiRequest(`/visits/${id}/sign`, {
      method: 'PUT',
      body: JSON.stringify({ signature }),
    }),
  checkout: (id: string) =>
    apiRequest(`/visits/${id}/checkout`, {
      method: 'PUT',
    }),
  getAudit: (id: string) => apiRequest(`/visits/${id}/audit`),
};

// Dashboard API
export const dashboardApi = {
  getFrontDesk: () => apiRequest('/dashboard/frontdesk'),
  getSecurity: () => apiRequest('/dashboard/security'),
};

// System API
export const systemApi = {
  initialize: () => apiRequest('/initialize', { method: 'POST' }),
  health: () => apiRequest('/health'),
};

import type { ProductRecord } from '../../shared/catalog/schema';

export interface AdminIssue {
  path: string;
  message: string;
}

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues?: AdminIssue[],
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...(method !== 'GET' ? { 'x-admin-request': '1' } : {}),
    ...((init.headers as Record<string, string> | undefined) ?? {}),
  };

  const response = await fetch(url, { credentials: 'include', ...init, headers });
  if (response.status === 204) return undefined as T;

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string; issues?: AdminIssue[] })
    | null;

  if (!response.ok) {
    throw new AdminApiError(
      data?.error ?? 'Não foi possível concluir a operação.',
      response.status,
      data?.issues,
    );
  }

  return data as T;
}

export function adminLogin(password: string): Promise<{ authenticated: true }> {
  return request('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function adminLogout(): Promise<void> {
  return request('/api/admin/logout', { method: 'POST' });
}

export function adminMe(): Promise<{ authenticated: true }> {
  return request('/api/admin/me');
}

export function adminListProducts(): Promise<ProductRecord[]> {
  return request('/api/admin/products');
}

export function adminGetProduct(id: string): Promise<ProductRecord> {
  return request(`/api/admin/products/${encodeURIComponent(id)}`);
}

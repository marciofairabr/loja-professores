import type { ProductDraft, ProductFile, ProductRecord } from '../../shared/catalog/schema';
import type { ProductPreviewView, TrackingSettings } from '../../shared/types';

export interface AdminIssue {
  path: string;
  message: string;
}

export type UploadKind = 'capas' | 'galeria' | 'pdfs' | 'amostras';

export interface UploadResult {
  path: string;
  url: string | null;
  bytes: number;
  mime: string;
  name: string;
}

export type AdminProductInput = Omit<ProductDraft, 'id' | 'slug' | 'status'> & {
  slug?: string;
  arquivoConteudo?: string | null;
  amostraConteudo?: string | null;
  arquivosConteudo?: ProductFile[];
};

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
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(init.body !== undefined && !isFormData ? { 'content-type': 'application/json' } : {}),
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

export function adminGetProductPreview(id: string): Promise<ProductPreviewView> {
  return request(`/api/admin/products/${encodeURIComponent(id)}/preview`);
}

export function adminCreateProduct(input: AdminProductInput): Promise<ProductRecord> {
  return request('/api/admin/products', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminUpdateProduct(id: string, input: AdminProductInput): Promise<ProductRecord> {
  return request(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function adminPublish(id: string): Promise<ProductRecord> {
  return request(`/api/admin/products/${encodeURIComponent(id)}/publicar`, { method: 'POST' });
}

export function adminUnpublish(id: string): Promise<ProductRecord> {
  return request(`/api/admin/products/${encodeURIComponent(id)}/despublicar`, { method: 'POST' });
}

export function adminArchive(id: string): Promise<ProductRecord> {
  return request(`/api/admin/products/${encodeURIComponent(id)}/arquivar`, { method: 'POST' });
}

export function adminDelete(id: string): Promise<void> {
  return request(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function adminUpload(kind: UploadKind, file: File): Promise<UploadResult> {
  const body = new FormData();
  body.append('file', file);
  return request(`/api/admin/uploads?kind=${kind}`, { method: 'POST', body });
}

export type AdminTrackingInput = Omit<TrackingSettings, 'atualizadoEm'>;

export function adminGetTracking(): Promise<TrackingSettings> {
  return request('/api/admin/tracking');
}

export function adminUpdateTracking(input: AdminTrackingInput): Promise<TrackingSettings> {
  return request('/api/admin/tracking', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

import type { ProductDraft, ProductFile, ProductRecord } from '../../shared/catalog/schema';
import type { ProductPreviewView, PurchasePlatform, SiteSettings, TrackingSettings } from '../../shared/types';

export interface AdminIssue {
  path: string;
  message: string;
}

export type UploadKind = 'capas' | 'galeria' | 'pdfs' | 'amostras' | 'midias';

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

export function adminUpdateSiteSettings(input: SiteSettings): Promise<SiteSettings> {
  return request('/api/admin/site-settings', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export interface AdminEmailSettingsView {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  hasPassword: boolean;
}

export interface AdminEmailSettingsInput {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpFrom: string;
}

export function adminGetEmailSettings(): Promise<AdminEmailSettingsView> {
  return request('/api/admin/email-settings');
}

export function adminUpdateEmailSettings(
  input: AdminEmailSettingsInput,
): Promise<AdminEmailSettingsView> {
  return request('/api/admin/email-settings', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
export interface AdminPaymentProvider {
  id: 'kiwify' | 'hotmart' | 'testenovoprovedor';
  nome: string;
  ativo: boolean;
  hasSecret: boolean;
  secretMasked: string;
}

export interface AdminPaymentProvidersSettings {
  checkoutRefParam: string;
  atualizadoEm: string | null;
  providers: AdminPaymentProvider[];
}

export interface AdminPaymentProvidersInput {
  checkoutRefParam: string;
  providers: Array<{
    id: 'kiwify' | 'hotmart' | 'testenovoprovedor';
    nome: string;
    ativo: boolean;
    secret?: string;
  }>;
}

export function adminGetPaymentProviders(): Promise<AdminPaymentProvidersSettings> {
  return request('/api/admin/payment-providers');
}

export function adminUpdatePaymentProviders(
  input: AdminPaymentProvidersInput,
): Promise<AdminPaymentProvidersSettings> {
  return request('/api/admin/payment-providers', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export interface AdminOverviewMember {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  updatedAt: string;
  entitlementsCount: number;
}

export interface AdminOverviewOrder {
  id: string;
  status: string;
  buyerName: string | null;
  buyerEmail: string | null;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  purchasesCount: number;
  paidCount: number;
}

export interface AdminOverviewProduct {
  id: string;
  nome: string;
  tipo: string;
  status: string;
  precoCentavos: number;
}

export interface AdminOverview {
  members: AdminOverviewMember[];
  orders: AdminOverviewOrder[];
  products: AdminOverviewProduct[];
}

export interface AdminEntitlement {
  id: string;
  product_id: string;
  order_id: string;
  purchase_id: string;
  granted_at: string;
  status: 'pendente' | 'liberado';
  release_at: string | null;
  released_at: string | null;
  productName: string;
}

export function adminOverview(): Promise<AdminOverview> {
  return request('/api/admin/overview');
}

export function adminMemberEntitlements(memberId: string): Promise<{ entitlements: AdminEntitlement[] }> {
  return request(`/api/admin/members/${encodeURIComponent(memberId)}/entitlements`);
}

export interface MemberTrackingSummary {
  orderId: string;
  orderStatus: string | null;
  firstPurchase: boolean | null;
  consentAnalise: boolean | null;
  consentMarketing: boolean | null;
  funnelEvents: { event: string; at: string }[];
  platforms: Record<PurchasePlatform, { status: string; sentAt: string | null }>;
  createdAt: string;
}

export interface MemberTrackingHistoryEntry {
  id: number;
  orderId: string | null;
  sessionId: string | null;
  email: string | null;
  kind: string;
  platform: string | null;
  providers: string[];
  funnelEvents: { event: string; at: string }[];
  consentAnalise: boolean | null;
  consentMarketing: boolean | null;
  firstPurchase: boolean | null;
  detail: Record<PurchasePlatform, { status: string; sentAt: string | null }>;
  createdAt: string;
}

export type MemberHistoryEntry = MemberTrackingHistoryEntry;

export interface MemberTrackingResponse {
  tracking: MemberTrackingSummary[];
  history: MemberHistoryEntry[];
  configured: Record<PurchasePlatform, boolean>;
}

export function getMemberTracking(memberId: string): Promise<MemberTrackingResponse> {
  return request(`/api/admin/members/${encodeURIComponent(memberId)}/tracking`);
}

export function adminGrantEntitlement(input: {
  email?: string;
  memberId?: string;
  productId: string;
  releaseNow?: boolean;
  releaseInDays?: number;
}): Promise<{ ok: boolean; granted: boolean; status?: 'pendente' | 'liberado'; memberId: string; productId: string }> {
  return request('/api/admin/entitlements/grant', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminReleaseEntitlement(input: {
  memberId: string;
  productId: string;
}): Promise<{ ok: boolean; released: boolean }> {
  return request('/api/admin/entitlements/release', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminRevokeEntitlement(input: {
  memberId: string;
  productId: string;
}): Promise<{ ok: boolean; revoked: boolean }> {
  return request('/api/admin/entitlements/revoke', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}


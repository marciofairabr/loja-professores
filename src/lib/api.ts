import type { Product } from '../../shared/catalog/schema';
import type {
  HealthView,
  OrderView,
  ProductPreviewView,
  PublicTrackingSettings,
  PurchasePlatform,
  SiteSettings,
} from '../../shared/types';
import type { StoredConsent } from './consent';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    ...init,
  });

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(data?.error ?? 'Não foi possível concluir a operação');
  }

  return data as T;
}

export function createOrder(productIds: string[]): Promise<OrderView> {
  return request<OrderView>('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ productIds }),
  });
}

export function getOrder(id: string): Promise<OrderView> {
  return request<OrderView>(`/api/orders/${id}`);
}

export function getCatalog(): Promise<Product[]> {
  return request<Product[]>('/api/products');
}

export function getSiteSettings(): Promise<SiteSettings> {
  return request<SiteSettings>('/api/site-settings').then((settings) => ({
    // Qualquer valor diferente de false explicito mantem o padrao atual (direto ao checkout).
    catalogAddGoesToCheckout: settings?.catalogAddGoesToCheckout !== false,
  }));
}

export function getProductPreview(slug: string): Promise<ProductPreviewView> {
  return request<ProductPreviewView>(`/api/products/${encodeURIComponent(slug)}/preview`);
}

export function demoPay(orderId: string, purchaseId: string): Promise<OrderView> {
  return request<OrderView>(`/api/demo/orders/${orderId}/purchases/${purchaseId}/pay`, {
    method: 'POST',
  });
}

export function getHealth(): Promise<HealthView> {
  return request<HealthView>('/api/health');
}

export function getPublicTracking(): Promise<PublicTrackingSettings> {
  return request<PublicTrackingSettings>('/api/tracking');
}

export interface ConsentSnapshot {
  decided: boolean;
  analise: boolean | null;
  marketing: boolean | null;
}

export function consentSnapshot(consent: StoredConsent | null): ConsentSnapshot {
  if (!consent) return { decided: false, analise: null, marketing: null };
  return { decided: true, analise: consent.analise, marketing: consent.marketing };
}

export function reportFunnel(input: {
  orderId?: string;
  sessionId?: string;
  events: { event: string; at: string }[];
  consent: ConsentSnapshot;
}): Promise<void> {
  return request<void>('/api/tracking/funnel', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function reportConversionSent(input: {
  orderId: string;
  platform: PurchasePlatform;
  consent: ConsentSnapshot;
}): Promise<void> {
  return request<void>('/api/tracking/conversion-sent', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getPendingConversions(): Promise<{
  orders: { order: OrderView; platforms: PurchasePlatform[] }[];
}> {
  return request('/api/members/pending-conversions');
}

export interface Member {
  id: string;
  email: string;
  name: string | null;
}

export interface LibraryProduct {
  id: string;
  slug: string;
  nome: string;
  descricao: string;
  imagem: string;
  materia: string;
  anoEscolar: string;
  tipo: string;
  formatoConteudo: string;
  temArquivo: boolean;
  acessoStatus?: 'pendente' | 'liberado';
  liberaEm?: string | null;
  liberadoEm?: string | null;
}

export type MemberFileKind =
  | 'video'
  | 'pdf'
  | 'image'
  | 'document'
  | 'spreadsheet'
  | 'text'
  | 'unsupported';

export interface MemberFile {
  nome: string;
  tamanho: number | null;
  tipo: MemberFileKind;
  mime: string;
  viewUrl: string;
  downloadUrl: string;
}

export interface MemberContent {
  productId: string;
  nome: string;
  formato: string;
  arquivos: MemberFile[];
}

export function memberMe(): Promise<{ member: Member }> {
  return request('/api/members/me');
}

export function memberLogin(email: string, password: string): Promise<{ member: Member }> {
  return request('/api/members/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

export function memberSetPassword(input: { email: string; orderId: string; password: string }): Promise<{ member: Member }> {
  return request('/api/members/set-password', { method: 'POST', body: JSON.stringify(input) });
}

export interface PurchaseEmailLookup {
  email: string;
  firstAccess: boolean;
}

export function lookupPurchaseEmail(orderId: string): Promise<PurchaseEmailLookup> {
  return request(`/api/members/purchase-email?orderId=${encodeURIComponent(orderId)}`);
}

export function memberLogout(): Promise<void> {
  return request('/api/members/logout', { method: 'POST' });
}

export function memberLibrary(): Promise<{ member: Member; products: LibraryProduct[] }> {
  return request('/api/members/library');
}

export function memberContent(productId: string): Promise<MemberContent> {
  return request(`/api/members/content/${productId}`);
}


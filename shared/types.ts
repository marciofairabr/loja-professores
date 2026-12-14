export type Provider = 'kiwify' | 'hotmart' | 'testenovoprovedor';

export type PurchasePlatform = 'meta' | 'ga4' | 'ads';

export type Subject =
  | 'matematica'
  | 'portugues'
  | 'ciencias'
  | 'historia'
  | 'geografia'
  | 'ingles';

export type SchoolYear =
  | '1ano'
  | '2ano'
  | '3ano'
  | '4ano'
  | '5ano'
  | '6ano'
  | '7ano'
  | '8ano'
  | '9ano'
  | 'medio';

export type ProductStatus = 'rascunho' | 'publicado' | 'arquivado';

export interface ProductPreviewView {
  resumo: string;
  imagens: string[];
  pdf: { url: string; paginas: number } | null;
}

export type PurchaseStatus = 'pendente' | 'pago' | 'recusado' | 'reembolsado';

export type OrderStatus =
  | 'pendente'
  | 'parcial'
  | 'pago'
  | 'recusado'
  | 'reembolsado'
  | 'abandonado';

export interface PurchaseView {
  id: string;
  provider: Provider;
  status: PurchaseStatus;
  amountCents: number;
  title: string;
  checkoutUrl: string;
  productId: string;
}

export interface OrderView {
  id: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
  purchases: PurchaseView[];
}

export interface HealthView {
  ok: boolean;
  mode: 'demo' | 'live';
}

export interface TrackingSettings {
  metaPixelId: string;
  metaAtivo: boolean;
  googleAdsId: string;
  googleAdsRotulo: string;
  googleAdsAtivo: boolean;
  ga4Id: string;
  ga4Ativo: boolean;
  clarityProjectId: string;
  atualizadoEm: string | null;
}

export interface SiteSettings {
  catalogAddGoesToCheckout: boolean;
}

export interface PublicTrackingSettings {
  metaPixelId: string | null;
  googleAds: { id: string; rotulo: string } | null;
  ga4Id: string | null;
  clarityProjectId: string | null;
}

export type Provider = 'kiwify' | 'hotmart';

export type Subject =
  | 'matematica'
  | 'portugues'
  | 'ciencias'
  | 'historia'
  | 'geografia'
  | 'ingles';

export type SchoolYear = '6ano' | '7ano' | '8ano' | '9ano' | 'medio';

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

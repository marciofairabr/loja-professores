import type { Provider } from '../../shared/types';

export interface NormalizedEvent {
  provider: Provider;
  externalId: string;
  status: 'pago' | 'recusado' | 'reembolsado';
  buyerName?: string;
  buyerEmail?: string;
  productId?: string;
  amountCents?: number;
  reference?: { orderId: string; purchaseId: string };
}

export function parseReference(ref: string | undefined | null): NormalizedEvent['reference'] {
  if (!ref) return undefined;
  const [orderId, purchaseId] = ref.split('.');
  if (!orderId || !purchaseId) return undefined;
  return { orderId, purchaseId };
}

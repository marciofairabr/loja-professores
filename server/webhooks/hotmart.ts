import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { parseReference, type NormalizedEvent } from './normalized';

const hotmartSchema = z.object({
  event: z.string().min(1),
  data: z
    .object({
      product: z
        .object({
          id: z.union([z.string(), z.number()]).optional(),
        })
        .passthrough()
        .optional(),
      purchase: z
        .object({
          transaction: z.string().optional(),
          status: z.string().optional(),
          price: z
            .object({
              value: z.number().optional(),
              currency_value: z.string().optional(),
            })
            .passthrough()
            .optional(),
          external_reference: z.string().optional().nullable(),
        })
        .passthrough()
        .optional(),
      buyer: z
        .object({
          name: z.string().optional().nullable(),
          email: z.string().optional().nullable(),
        })
        .passthrough()
        .optional(),
    })
    .passthrough()
    .optional(),
});

const STATUS_MAP: Record<string, NormalizedEvent['status']> = {
  PURCHASE_APPROVED: 'pago',
  PURCHASE_COMPLETE: 'pago',
  PURCHASE_REFUNDED: 'reembolsado',
  PURCHASE_CHARGEBACK: 'reembolsado',
  PURCHASE_PROTEST: 'reembolsado',
  PURCHASE_CANCELED: 'recusado',
};

export function verifyHotmartHottok(hottok: string | undefined, secret: string): boolean {
  if (!hottok || !secret) return false;
  const a = Buffer.from(hottok);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function normalizeHotmart(rawBody: Buffer): NormalizedEvent | null {
  const parsed = hotmartSchema.parse(JSON.parse(rawBody.toString('utf8')));
  const status = STATUS_MAP[parsed.event];
  if (!status) return null;

  const purchase = parsed.data?.purchase;
  if (!purchase?.transaction) {
    throw new Error('payload da Hotmart sem transação');
  }

  const value = purchase.price?.value;
  const productId = parsed.data?.product?.id;

  return {
    provider: 'hotmart',
    externalId: purchase.transaction,
    status,
    buyerName: parsed.data?.buyer?.name ?? undefined,
    buyerEmail: parsed.data?.buyer?.email ?? undefined,
    productId: productId === undefined ? undefined : String(productId),
    amountCents: value === undefined ? undefined : Math.round(value * 100),
    reference: parseReference(purchase.external_reference ?? undefined),
  };
}

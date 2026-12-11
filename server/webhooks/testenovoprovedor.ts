import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { parseReference, type NormalizedEvent } from './normalized';

const schema = z.object({
  event_id: z.string().min(1),
  status: z.string().min(1),
  buyer_name: z.string().optional().nullable(),
  buyer_email: z.string().email().optional().nullable(),
  product_id: z.union([z.string(), z.number()]).optional().nullable(),
  amount_cents: z.number().int().nonnegative().optional(),
  reference: z.string().optional().nullable(),
});

const STATUS_MAP: Record<string, NormalizedEvent['status']> = {
  paid: 'pago',
  aprovado: 'pago',
  pago: 'pago',
  refused: 'recusado',
  recusado: 'recusado',
  refunded: 'reembolsado',
  reembolsado: 'reembolsado',
};

export function verifyTestProviderToken(token: string | undefined, secret: string): boolean {
  if (!secret) return true; // demo/no-secret mode
  if (!token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function normalizeTestProvider(rawBody: Buffer): NormalizedEvent | null {
  const parsed = schema.parse(JSON.parse(rawBody.toString('utf8')));
  const status = STATUS_MAP[parsed.status.toLowerCase()];
  if (!status) return null;
  return {
    provider: 'testenovoprovedor',
    externalId: parsed.event_id,
    status,
    buyerName: parsed.buyer_name ?? undefined,
    buyerEmail: parsed.buyer_email ?? undefined,
    productId: parsed.product_id == null ? undefined : String(parsed.product_id),
    amountCents: parsed.amount_cents,
    reference: parseReference(parsed.reference ?? undefined),
  };
}

import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { parseReference, type NormalizedEvent } from './normalized';

const kiwifySchema = z.object({
  order_id: z.string().min(1),
  order_ref: z.string().optional().nullable(),
  order_status: z.string().min(1),
  Customer: z
    .object({
      full_name: z.string().optional().nullable(),
      email: z.string().optional().nullable(),
    })
    .passthrough()
    .optional(),
  Product: z
    .object({
      product_id: z.union([z.string(), z.number()]).optional(),
    })
    .passthrough()
    .optional(),
  Commissions: z
    .array(
      z
        .object({
          charge_amount: z.union([z.number(), z.string()]).optional(),
        })
        .passthrough(),
    )
    .optional(),
});

const STATUS_MAP: Record<string, NormalizedEvent['status']> = {
  paid: 'pago',
  refunded: 'reembolsado',
  refused: 'recusado',
  canceled: 'recusado',
};

export function verifyKiwifySignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac('sha1', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function normalizeKiwify(rawBody: Buffer): NormalizedEvent | null {
  const parsed = kiwifySchema.parse(JSON.parse(rawBody.toString('utf8')));
  const status = STATUS_MAP[parsed.order_status];
  if (!status) return null;

  const chargeAmount = parsed.Commissions?.[0]?.charge_amount;
  const amountCents =
    chargeAmount === undefined ? undefined : Math.round(Number(chargeAmount));

  return {
    provider: 'kiwify',
    externalId: parsed.order_id,
    status,
    buyerName: parsed.Customer?.full_name ?? undefined,
    buyerEmail: parsed.Customer?.email ?? undefined,
    productId:
      parsed.Product?.product_id === undefined ? undefined : String(parsed.Product.product_id),
    amountCents,
    reference: parseReference(parsed.order_ref ?? undefined),
  };
}

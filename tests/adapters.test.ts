import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalizeHotmart, verifyHotmartHottok } from '../server/webhooks/hotmart';
import { normalizeKiwify, verifyKiwifySignature } from '../server/webhooks/kiwify';

const kiwifyBody = Buffer.from(
  JSON.stringify({
    order_id: 'kp-1',
    order_ref: 'ord-1.pur-1',
    order_status: 'paid',
    Customer: { full_name: 'Ana', email: 'ana@escola.br' },
    Product: { product_id: 'kiwify-matematica-8ano-funcoes' },
    Commissions: [{ charge_amount: 3990 }],
  }),
);

const hotmartBody = Buffer.from(
  JSON.stringify({
    event: 'PURCHASE_APPROVED',
    data: {
      product: { id: 'hotmart-portugues-9ano-redacao' },
      purchase: {
        transaction: 'HP-1',
        status: 'APPROVED',
        price: { value: 29.9, currency_value: 'BRL' },
        external_reference: 'ord-1.pur-2',
      },
      buyer: { name: 'Ana', email: 'ana@escola.br' },
    },
  }),
);

describe('kiwify', () => {
  const signature = createHmac('sha1', 'segredo').update(kiwifyBody).digest('hex');

  it('valida assinatura', () => {
    expect(verifyKiwifySignature(kiwifyBody, signature, 'segredo')).toBe(true);
    expect(verifyKiwifySignature(kiwifyBody, 'x', 'segredo')).toBe(false);
    expect(verifyKiwifySignature(kiwifyBody, undefined, 'segredo')).toBe(false);
  });

  it('normaliza pagamento', () => {
    expect(normalizeKiwify(kiwifyBody)).toMatchObject({
      provider: 'kiwify',
      externalId: 'kp-1',
      status: 'pago',
      buyerEmail: 'ana@escola.br',
      amountCents: 3990,
      reference: { orderId: 'ord-1', purchaseId: 'pur-1' },
    });
  });

  it('rejeita payload sem campos obrigatórios', () => {
    expect(() => normalizeKiwify(Buffer.from('{}'))).toThrow();
  });
});

describe('hotmart', () => {
  it('valida hottok', () => {
    expect(verifyHotmartHottok('tok', 'tok')).toBe(true);
    expect(verifyHotmartHottok('x', 'tok')).toBe(false);
    expect(verifyHotmartHottok(undefined, 'tok')).toBe(false);
  });

  it('normaliza e converte valor decimal em centavos', () => {
    expect(normalizeHotmart(hotmartBody)).toMatchObject({
      provider: 'hotmart',
      externalId: 'HP-1',
      status: 'pago',
      amountCents: 2990,
      reference: { orderId: 'ord-1', purchaseId: 'pur-2' },
    });
  });

  it('ignora evento sem mudança de status', () => {
    const body = Buffer.from(
      JSON.stringify({ event: 'PURCHASE_OUT_OF_SHOPPING_CART', data: {} }),
    );
    expect(normalizeHotmart(body)).toBeNull();
  });

  it('rejeita payload sem campos obrigatórios', () => {
    expect(() =>
      normalizeHotmart(Buffer.from('{"event":"PURCHASE_APPROVED","data":{}}')),
    ).toThrow();
  });
});

import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app';
import { loadConfig } from '../server/config';
import { createDatabase, migrate } from '../server/db';
import { createOrder, setPurchaseStatus } from '../server/orders';
import { seedCatalog } from '../server/products';

let db: ReturnType<typeof createDatabase>;
let app: ReturnType<typeof createApp>;
const secret = 'segredo-kiwify';

beforeEach(() => {
  db = createDatabase(':memory:');
  migrate(db);
  seedCatalog(db);
  app = createApp({
    db,
    config: loadConfig({
      PAYMENT_MODE: 'demo',
      DEMO_SECRET: 'd',
      KIWIFY_WEBHOOK_SECRET: secret,
      HOTMART_HOTTOK: 'tok',
    } as NodeJS.ProcessEnv),
  });
});

function signed(body: string) {
  return createHmac('sha1', secret).update(body).digest('hex');
}

function kiwifyPayload(orderId: string, purchaseId: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    order_id: `ext-${purchaseId}`,
    order_ref: `${orderId}.${purchaseId}`,
    order_status: 'paid',
    Customer: { full_name: 'Ana', email: 'ana@escola.br' },
    Product: { product_id: 'kiwify-matematica-8ano-funcoes' },
    Commissions: [{ charge_amount: 3990 }],
    ...extra,
  });
}

function getOrderStatus(id: string) {
  return (db.prepare('select status from orders where id = ?').get(id) as { status: string }).status;
}

describe('webhook kiwify', () => {
  it('rejeita assinatura inválida sem gravar', async () => {
    const order = createOrder(db, { productIds: ['matematica-8ano-funcoes'] });
    const body = kiwifyPayload(order.id, order.purchases[0].id);
    await request(app)
      .post('/api/webhooks/kiwify?signature=errada')
      .set('content-type', 'application/json')
      .send(body)
      .expect(401);
    expect(getOrderStatus(order.id)).toBe('pendente');
  });

  it('casa pela referência e marca pago', async () => {
    const order = createOrder(db, { productIds: ['matematica-8ano-funcoes'] });
    const body = kiwifyPayload(order.id, order.purchases[0].id);
    await request(app)
      .post(`/api/webhooks/kiwify?signature=${signed(body)}`)
      .set('content-type', 'application/json')
      .send(body)
      .expect(200);
    expect(getOrderStatus(order.id)).toBe('pago');
  });

  it('é idempotente em evento repetido', async () => {
    const order = createOrder(db, { productIds: ['matematica-8ano-funcoes'] });
    const body = kiwifyPayload(order.id, order.purchases[0].id);
    const url = `/api/webhooks/kiwify?signature=${signed(body)}`;
    await request(app).post(url).set('content-type', 'application/json').send(body).expect(200);
    await request(app).post(url).set('content-type', 'application/json').send(body).expect(200);
    expect(db.prepare('select count(*) as n from purchases').get()).toEqual({ n: 1 });
  });

  it('não regride status após reembolso', async () => {
    const order = createOrder(db, { productIds: ['matematica-8ano-funcoes'] });
    setPurchaseStatus(db, order.purchases[0].id, 'reembolsado');
    const body = kiwifyPayload(order.id, order.purchases[0].id);
    await request(app)
      .post(`/api/webhooks/kiwify?signature=${signed(body)}`)
      .set('content-type', 'application/json')
      .send(body)
      .expect(200);
    expect(getOrderStatus(order.id)).toBe('reembolsado');
  });

  it('usa fallback por produto e e-mail', async () => {
    const order = createOrder(db, {
      productIds: ['matematica-8ano-funcoes', 'ciencias-7ano-ecossistemas'],
    });
    db.prepare('update orders set buyer_email = ? where id = ?').run('ana@escola.br', order.id);
    const body = kiwifyPayload(order.id, 'sem-ref', {
      order_ref: undefined,
      Product: { product_id: 'kiwify-ciencias-7ano-ecossistemas' },
      Commissions: [{ charge_amount: 3490 }],
    });
    await request(app)
      .post(`/api/webhooks/kiwify?signature=${signed(body)}`)
      .set('content-type', 'application/json')
      .send(body)
      .expect(200);
    expect(getOrderStatus(order.id)).toBe('parcial');
  });

  it('payload malformado responde 400', async () => {
    const body = '{"order_id":"x"}';
    await request(app)
      .post(`/api/webhooks/kiwify?signature=${signed(body)}`)
      .set('content-type', 'application/json')
      .send(body)
      .expect(400);
  });

  it('sem casamento responde 202 e registra evento', async () => {
    const body = kiwifyPayload('ord-x', 'pur-x');
    await request(app)
      .post(`/api/webhooks/kiwify?signature=${signed(body)}`)
      .set('content-type', 'application/json')
      .send(body)
      .expect(202);
    expect(db.prepare('select count(*) as n from unmatched_events').get()).toEqual({ n: 1 });
  });
});

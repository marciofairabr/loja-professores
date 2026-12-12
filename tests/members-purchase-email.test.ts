import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { setMemberPassword, upsertMemberFromPurchase } from '../server/members';
import { createOrder } from '../server/orders';
import { createTestApp, type TestApp } from './helpers/app';

let testApp: TestApp;

beforeEach(() => {
  testApp = createTestApp();
  // migrate() creates purchases without buyer_email (only orders has it);
  // the spec's fallback reads purchases.buyer_email, so add it for these tests.
  testApp.db.exec('ALTER TABLE purchases ADD COLUMN buyer_email TEXT');
});

const NOT_FOUND_BODY = { error: 'pedido não encontrado para ativação' };

function createPaidOrder({
  orderEmail,
  purchaseEmail,
}: {
  orderEmail: string | null;
  purchaseEmail: string | null;
}): string {
  const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
  testApp.db
    .prepare("UPDATE purchases SET status = 'pago', buyer_email = ? WHERE order_id = ?")
    .run(purchaseEmail, order.id);
  testApp.db.prepare('UPDATE orders SET buyer_email = ? WHERE id = ?').run(orderEmail, order.id);
  return order.id;
}

describe('GET /api/members/purchase-email', () => {
  it('returns purchase email and firstAccess:true for a locked member', async () => {
    const email = 'comprador@exemplo.com';
    const orderId = createPaidOrder({ orderEmail: email, purchaseEmail: email });
    upsertMemberFromPurchase(testApp.db, { email });

    const res = await request(testApp.app).get('/api/members/purchase-email').query({ orderId });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email, firstAccess: true });
  });

  it('returns firstAccess:false when the member already activated their password', async () => {
    const email = 'comprador@exemplo.com';
    const orderId = createPaidOrder({ orderEmail: email, purchaseEmail: email });
    const member = upsertMemberFromPurchase(testApp.db, { email });
    setMemberPassword(testApp.db, member.id, 'senha-forte-123');

    const res = await request(testApp.app).get('/api/members/purchase-email').query({ orderId });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email, firstAccess: false });
  });

  it('returns 404 when the purchase is still pending', async () => {
    const email = 'comprador@exemplo.com';
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    testApp.db.prepare('UPDATE orders SET buyer_email = ? WHERE id = ?').run(email, order.id);

    const res = await request(testApp.app).get('/api/members/purchase-email').query({ orderId: order.id });

    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND_BODY);
  });

  it('returns 404 for an unknown orderId', async () => {
    const res = await request(testApp.app)
      .get('/api/members/purchase-email')
      .query({ orderId: '00000000-0000-0000-0000-000000000000' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND_BODY);
  });

  it('falls back to the paid purchase email when orders.buyer_email is null', async () => {
    const email = 'comprador@exemplo.com';
    const orderId = createPaidOrder({ orderEmail: null, purchaseEmail: email });
    upsertMemberFromPurchase(testApp.db, { email });

    const res = await request(testApp.app).get('/api/members/purchase-email').query({ orderId });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email, firstAccess: true });
  });
});

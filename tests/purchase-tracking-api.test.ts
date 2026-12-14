import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildDemoEvent } from '../server/demo';
import { createSession, findMemberByEmail, upsertMemberFromPurchase } from '../server/members';
import { createOrder, findPurchase, getOrderView } from '../server/orders';
import { saveTrackingSettings } from '../server/tracking';
import { processEvent } from '../server/webhooks/process';
import { createTestApp, loginAsAdmin, type TestApp } from './helpers/app';

let testApp: TestApp;

beforeEach(() => {
  testApp = createTestApp();
});

interface TrackingRow {
  order_id: string;
  buyer_email: string | null;
  first_purchase: number;
  first_purchase_computed: number;
  consent_analise: number | null;
  consent_marketing: number | null;
  funnel_events_json: string;
  conv_meta_status: string;
  conv_meta_sent_at: string | null;
  conv_ga4_status: string;
  conv_ga4_sent_at: string | null;
  conv_ads_status: string;
  conv_ads_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

function trackingRow(orderId: string): TrackingRow | undefined {
  return testApp.db
    .prepare('SELECT * FROM purchase_tracking WHERE order_id = ?')
    .get(orderId) as TrackingRow | undefined;
}

function funnelEvents(row: TrackingRow): { event: string; at: string }[] {
  return JSON.parse(row.funnel_events_json) as { event: string; at: string }[];
}

function payPurchase(orderId: string, purchaseIndex: number, email: string): void {
  const order = getOrderView(testApp.db, orderId)!;
  const purchase = findPurchase(testApp.db, order.purchases[purchaseIndex].id)!;
  const event = { ...buildDemoEvent(purchase), buyerEmail: email };
  const result = processEvent(testApp.db, event);
  expect(result.matched).toBe(true);
}

function seedSettingsMetaGa4Only(): void {
  saveTrackingSettings(testApp.db, {
    metaPixelId: '123456789012345',
    metaAtivo: true,
    googleAdsId: 'AW-123456789',
    googleAdsRotulo: '',
    googleAdsAtivo: true,
    ga4Id: 'G-ABCD1234',
    ga4Ativo: true,
    clarityProjectId: '',
  });
}

function memberCookie(email: string): string {
  const member = findMemberByEmail(testApp.db, email)!;
  const session = createSession(testApp.db, member.id);
  return `ap_session=${session.token}`;
}

const UNDECIDED = { decided: false, analise: null, marketing: null };

describe('purchase tracking records', () => {
  it('(a) funnel report creates row, merges without duplicates and undecided consent does not erase known consent', async () => {
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });

    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        events: [
          { event: 'PageView', at: '2026-12-11T10:00:00.000Z' },
          { event: 'ViewContent', at: '2026-12-11T10:01:00.000Z' },
        ],
        consent: UNDECIDED,
      })
      .expect(204);

    let row = trackingRow(order.id)!;
    expect(row).toBeTruthy();
    expect(row.buyer_email).toBeNull();
    expect(row.consent_analise).toBeNull();
    expect(row.consent_marketing).toBeNull();
    expect(row.conv_meta_status).toBe('pendente');
    expect(row.conv_ga4_status).toBe('pendente');
    expect(row.conv_ads_status).toBe('pendente');
    expect(funnelEvents(row)).toEqual([
      { event: 'PageView', at: '2026-12-11T10:00:00.000Z' },
      { event: 'ViewContent', at: '2026-12-11T10:01:00.000Z' },
    ]);

    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        events: [
          { event: 'PageView', at: '2026-12-11T10:00:00.000Z' },
          { event: 'AddToCart', at: '2026-12-11T10:02:00.000Z' },
        ],
        consent: { decided: true, analise: true, marketing: false },
      })
      .expect(204);

    row = trackingRow(order.id)!;
    expect(funnelEvents(row)).toEqual([
      { event: 'PageView', at: '2026-12-11T10:00:00.000Z' },
      { event: 'ViewContent', at: '2026-12-11T10:01:00.000Z' },
      { event: 'AddToCart', at: '2026-12-11T10:02:00.000Z' },
    ]);
    expect(row.consent_analise).toBe(1);
    expect(row.consent_marketing).toBe(0);

    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        events: [{ event: 'InitiateCheckout', at: '2026-12-11T10:03:00.000Z' }],
        consent: UNDECIDED,
      })
      .expect(204);

    row = trackingRow(order.id)!;
    expect(row.consent_analise).toBe(1);
    expect(row.consent_marketing).toBe(0);
    expect(funnelEvents(row)).toHaveLength(4);

    // Unknown order: still 204 and no row is created.
    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({ orderId: 'pedido-inexistente', events: [], consent: UNDECIDED })
      .expect(204);
    expect(trackingRow('pedido-inexistente')).toBeUndefined();

    // Invalid event name: 400.
    const invalid = await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        events: [{ event: 'EventoInvalido', at: '2026-12-11T10:04:00.000Z' }],
        consent: UNDECIDED,
      });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: 'dados inválidos' });
  });

  it('(b) payment via processEvent creates record with normalized email and firstPurchase; second paid order is not first', () => {
    const rawEmail = '  Comprador.Demo@Exemplo.COM ';
    const order1 = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order1.id, 0, rawEmail);

    let row1 = trackingRow(order1.id)!;
    expect(row1.buyer_email).toBe('comprador.demo@exemplo.com');
    expect(row1.first_purchase).toBe(1);

    // Replay of the same paid event keeps firstPurchase frozen.
    payPurchase(order1.id, 0, rawEmail);
    row1 = trackingRow(order1.id)!;
    expect(row1.first_purchase).toBe(1);
    expect(row1.buyer_email).toBe('comprador.demo@exemplo.com');

    const order2 = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order2.id, 0, 'comprador.demo@exemplo.com');

    const row2 = trackingRow(order2.id)!;
    expect(row2.buyer_email).toBe('comprador.demo@exemplo.com');
    expect(row2.first_purchase).toBe(0);

    expect(trackingRow(order1.id)!.first_purchase).toBe(1);
  });

  it('(c) pending-conversions returns only fully paid order and only configured pendente platforms', async () => {
    seedSettingsMetaGa4Only();
    const email = 'membro@exemplo.com';

    const fullOrder = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(fullOrder.id, 0, email);

    const partialOrder = createOrder(testApp.db, {
      productIds: ['matematica-8ano-funcoes', 'portugues-9ano-redacao'],
    });
    payPurchase(partialOrder.id, 0, email);
    expect(getOrderView(testApp.db, partialOrder.id)!.status).toBe('parcial');

    const unauthenticated = await request(testApp.app).get('/api/members/pending-conversions');
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body).toEqual({ error: 'não autenticado' });

    const res = await request(testApp.app)
      .get('/api/members/pending-conversions')
      .set('Cookie', memberCookie(email))
      .expect(200);

    expect(res.body.orders).toHaveLength(1);
    expect(res.body.orders[0].order.id).toBe(fullOrder.id);
    expect(res.body.orders[0].order.status).toBe('pago');
    expect(res.body.orders[0].platforms).toContain('meta');
    expect(res.body.orders[0].platforms).toContain('ga4');
    expect(res.body.orders[0].platforms).not.toContain('ads');
  });

  it('(d) conversion-sent marks only that platform, replay does not change, partial order is not acked', async () => {
    const email = 'ack@exemplo.com';
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order.id, 0, email);

    const ack = await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({
        orderId: order.id,
        platform: 'ga4',
        consent: { decided: true, analise: true, marketing: false },
      })
      .expect(200);
    expect(ack.body).toEqual({ ok: true, changed: true });

    let row = trackingRow(order.id)!;
    expect(row.conv_ga4_status).toBe('enviada');
    expect(row.conv_ga4_sent_at).toBeTruthy();
    expect(row.conv_meta_status).toBe('pendente');
    expect(row.consent_analise).toBe(1);

    const replay = await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({
        orderId: order.id,
        platform: 'ga4',
        consent: { decided: true, analise: true, marketing: false },
      })
      .expect(200);
    expect(replay.body).toEqual({ ok: true, changed: false });

    const partialOrder = createOrder(testApp.db, {
      productIds: ['matematica-8ano-funcoes', 'portugues-9ano-redacao'],
    });
    payPurchase(partialOrder.id, 0, email);

    const partialAck = await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({ orderId: partialOrder.id, platform: 'ga4', consent: UNDECIDED })
      .expect(200);
    expect(partialAck.body).toEqual({ ok: true, changed: false });
    expect(trackingRow(partialOrder.id)!.conv_ga4_status).toBe('pendente');

    const invalid = await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({ orderId: order.id, platform: 'tiktok', consent: UNDECIDED });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: 'dados inválidos' });
  });

  it('(e) refund via processEvent cancels pendente platforms and preserves enviada', async () => {
    const email = 'reembolso@exemplo.com';
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order.id, 0, email);

    await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({ orderId: order.id, platform: 'ga4', consent: UNDECIDED })
      .expect(200);

    const purchase = findPurchase(testApp.db, getOrderView(testApp.db, order.id)!.purchases[0].id)!;
    const result = processEvent(testApp.db, {
      ...buildDemoEvent(purchase),
      status: 'reembolsado',
      buyerEmail: email,
    });
    expect(result.matched).toBe(true);

    const row = trackingRow(order.id)!;
    expect(row.conv_ga4_status).toBe('enviada');
    expect(row.conv_meta_status).toBe('cancelada');
    expect(row.conv_ads_status).toBe('cancelada');
  });

  it('(f) funnel report after enviada does not change status, email or firstPurchase', async () => {
    const email = 'tardio@exemplo.com';
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order.id, 0, email);

    await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({ orderId: order.id, platform: 'ga4', consent: UNDECIDED })
      .expect(200);

    const before = trackingRow(order.id)!;
    expect(before.first_purchase).toBe(1);

    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        events: [{ event: 'Purchase', at: '2026-12-11T11:00:00.000Z' }],
        consent: UNDECIDED,
      })
      .expect(204);

    const after = trackingRow(order.id)!;
    expect(after.conv_ga4_status).toBe('enviada');
    expect(after.conv_ga4_sent_at).toBe(before.conv_ga4_sent_at);
    expect(after.conv_meta_status).toBe(before.conv_meta_status);
    expect(after.buyer_email).toBe(email);
    expect(after.first_purchase).toBe(before.first_purchase);
    expect(funnelEvents(after)).toEqual([{ event: 'Purchase', at: '2026-12-11T11:00:00.000Z' }]);
  });

  it('(g) admin tracking endpoint requires admin session and returns member records', async () => {
    const email = 'admin-view@exemplo.com';
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order.id, 0, email);

    const member = findMemberByEmail(testApp.db, email)!;
    expect(member).toBeTruthy();

    await request(testApp.app).get(`/api/admin/members/${member.id}/tracking`).expect(401);

    const agent = await loginAsAdmin(testApp.app);
    const res = await agent.get(`/api/admin/members/${member.id}/tracking`).expect(200);

    expect(res.body.tracking).toHaveLength(1);
    expect(res.body.tracking[0]).toMatchObject({
      orderId: order.id,
      orderStatus: 'pago',
      firstPurchase: true,
      platforms: {
        meta: { status: 'pendente', sentAt: null },
        ga4: { status: 'pendente', sentAt: null },
        ads: { status: 'pendente', sentAt: null },
      },
    });
    expect(res.body.tracking[0].createdAt).toEqual(expect.any(String));
    expect(Array.isArray(res.body.history)).toBe(true);
  });

  it('(h) history is append-only across both orders of the same email; no-change ack replay does not append', async () => {
    const email = 'historico@exemplo.com';
    const allHistory = () =>
      (
        testApp.db
          .prepare('SELECT * FROM purchase_tracking_history ORDER BY id ASC')
          .all() as Record<string, unknown>[]
      ).map((row) => ({ ...row }));

    const order1 = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order1.id,
        events: [{ event: 'PageView', at: '2026-12-11T09:00:00.000Z' }],
        consent: { decided: true, analise: true, marketing: null },
      })
      .expect(204);

    payPurchase(order1.id, 0, email);

    const ack = await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({ orderId: order1.id, platform: 'ga4', consent: UNDECIDED })
      .expect(200);
    expect(ack.body).toEqual({ ok: true, changed: true });

    const snapshotBefore = allHistory();
    expect(snapshotBefore.map((row) => row.kind)).toEqual(['funil', 'pagamento', 'conversao']);
    expect(snapshotBefore[0].buyer_email).toBeNull();
    expect(snapshotBefore[0].order_id).toBe(order1.id);
    expect(snapshotBefore[2].platform).toBe('ga4');
    const detailBefore = JSON.parse(snapshotBefore[2].detail_json as string);
    expect(detailBefore.ga4.status).toBe('enviada');
    expect(detailBefore.meta.status).toBe('pendente');

    const order2 = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    payPurchase(order2.id, 0, email);

    const replay = await request(testApp.app)
      .post('/api/tracking/conversion-sent')
      .send({ orderId: order1.id, platform: 'ga4', consent: UNDECIDED })
      .expect(200);
    expect(replay.body).toEqual({ ok: true, changed: false });

    const snapshotAfter = allHistory();
    // Only the order2 payment appended a row; earlier rows are untouched (ids stable, nothing deleted/updated).
    expect(snapshotAfter).toHaveLength(snapshotBefore.length + 1);
    expect(snapshotAfter.slice(0, snapshotBefore.length)).toEqual(snapshotBefore);
    expect(snapshotAfter[snapshotAfter.length - 1].order_id).toBe(order2.id);
    expect(snapshotAfter[snapshotAfter.length - 1].kind).toBe('pagamento');
    expect(
      snapshotAfter.filter(
        (row) => row.kind === 'conversao' && row.order_id === order1.id && row.platform === 'ga4',
      ),
    ).toHaveLength(1);

    const member = findMemberByEmail(testApp.db, email)!;
    const agent = await loginAsAdmin(testApp.app);
    const res = await agent.get(`/api/admin/members/${member.id}/tracking`).expect(200);

    // History is returned oldest-first (chronological timeline).
    const chronological = res.body.history;
    expect(chronological.map((entry: { kind: string }) => entry.kind)).toEqual([
      'funil',
      'pagamento',
      'conversao',
      'pagamento',
    ]);
    expect(chronological.map((entry: { orderId: string }) => entry.orderId)).toEqual([
      order1.id,
      order1.id,
      order1.id,
      order2.id,
    ]);
    const conversaoEntry = chronological.find((entry: { kind: string }) => entry.kind === 'conversao');
    expect(conversaoEntry.platform).toBe('ga4');
    expect(conversaoEntry.detail.ga4.status).toBe('enviada');
    expect(conversaoEntry.detail.meta.status).toBe('pendente');
    expect(chronological[1].providers).toContain('kiwify');
    expect(chronological[1].email).toBe(email);
  });

  it('(i) session-only funnel appends pre-order history, links to the order later and stays byte-identical', async () => {
    const email = 'sessao@exemplo.com';
    const sessionId = 'sessao-venda-1';
    const allHistory = () =>
      (
        testApp.db
          .prepare('SELECT * FROM purchase_tracking_history ORDER BY id ASC')
          .all() as Record<string, unknown>[]
      ).map((row) => ({ ...row }));

    // Pre-order report (sales page funnel, before any order exists).
    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        sessionId,
        events: [{ event: 'ViewContent', at: '2026-12-11T08:00:00.000Z' }],
        consent: UNDECIDED,
      })
      .expect(204);

    const summaries = testApp.db.prepare('SELECT * FROM purchase_tracking').all();
    expect(summaries).toHaveLength(0);

    const historyAfterSession = allHistory();
    expect(historyAfterSession).toHaveLength(1);
    expect(historyAfterSession[0].kind).toBe('funil');
    expect(historyAfterSession[0].order_id).toBeNull();
    expect(historyAfterSession[0].session_id).toBe(sessionId);
    expect(historyAfterSession[0].buyer_email).toBeNull();
    expect(historyAfterSession[0].providers_json).toBe('[]');
    const preOrderRow = historyAfterSession[0];

    // Neither orderId nor sessionId: 400.
    const invalid = await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({ events: [], consent: UNDECIDED });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: 'dados inválidos' });

    // Order-linked report with the same session links the summary row.
    const order = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        sessionId,
        events: [{ event: 'AddToCart', at: '2026-12-11T08:05:00.000Z' }],
        consent: { decided: true, analise: true, marketing: null },
      })
      .expect(204);

    const summary = testApp.db
      .prepare('SELECT funnel_session_id FROM purchase_tracking WHERE order_id = ?')
      .get(order.id) as { funnel_session_id: string | null };
    expect(summary.funnel_session_id).toBe(sessionId);

    // A different session later does not overwrite the first linked session.
    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order.id,
        sessionId: 'sessao-diferente',
        events: [{ event: 'InitiateCheckout', at: '2026-12-11T08:06:00.000Z' }],
        consent: UNDECIDED,
      })
      .expect(204);
    const summaryAfter = testApp.db
      .prepare('SELECT funnel_session_id FROM purchase_tracking WHERE order_id = ?')
      .get(order.id) as { funnel_session_id: string | null };
    expect(summaryAfter.funnel_session_id).toBe(sessionId);

    payPurchase(order.id, 0, email);

    // The pre-order history row is byte-identical after linking/payment (append-only preserved).
    const historyAfterLink = allHistory();
    expect(historyAfterLink[0]).toEqual(preOrderRow);

    const member = findMemberByEmail(testApp.db, email)!;
    const agent = await loginAsAdmin(testApp.app);
    const res = await agent.get(`/api/admin/members/${member.id}/tracking`).expect(200);

    const history = res.body.history;
    expect(history[0].kind).toBe('funil');
    expect(history[0].orderId).toBeNull();
    expect(history[0].sessionId).toBe(sessionId);
    expect(history.map((entry: { kind: string }) => entry.kind)).toEqual([
      'funil',
      'funil',
      'funil',
      'pagamento',
    ]);
    const orderEntries = history.filter(
      (entry: { orderId: string | null }) => entry.orderId === order.id,
    );
    expect(orderEntries.length).toBeGreaterThan(0);
    expect(orderEntries.every((entry: { sessionId: string | null }) => entry.sessionId === sessionId)).toBe(true);
    const last = history[history.length - 1];
    expect(last.kind).toBe('pagamento');
    expect(last.orderId).toBe(order.id);
  });

  it('(j) computes first_purchase at payment completion when the row was created by a funnel report', async () => {
    const email = 'funil-primeiro@exemplo.com';
    const member = upsertMemberFromPurchase(testApp.db, { email });
    const order1 = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });

    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({
        orderId: order1.id,
        events: [{ event: 'AddToCart', at: '2026-12-11T22:00:00.000Z' }],
        consent: UNDECIDED,
      })
      .expect(204);
    expect(trackingRow(order1.id)!.first_purchase_computed).toBe(0);

    // Sem pagamento o registro ainda nao tem e-mail: nao aparece na lista do membro.
    const agent = await loginAsAdmin(testApp.app);
    const before = await agent.get(`/api/admin/members/${member.id}/tracking`).expect(200);
    expect(before.body.tracking.find((t: { orderId: string }) => t.orderId === order1.id)).toBeUndefined();

    payPurchase(order1.id, 0, email);
    expect(trackingRow(order1.id)!.first_purchase).toBe(1);
    expect(trackingRow(order1.id)!.first_purchase_computed).toBe(1);

    const order2 = createOrder(testApp.db, { productIds: ['matematica-8ano-funcoes'] });
    await request(testApp.app)
      .post('/api/tracking/funnel')
      .send({ orderId: order2.id, events: [], consent: UNDECIDED })
      .expect(204);
    payPurchase(order2.id, 0, email);
    expect(trackingRow(order2.id)!.first_purchase).toBe(0);
    expect(trackingRow(order2.id)!.first_purchase_computed).toBe(1);

    // Replay do pagamento do primeiro pedido nao altera o valor ja computado.
    payPurchase(order1.id, 0, email);
    expect(trackingRow(order1.id)!.first_purchase).toBe(1);
  });
});

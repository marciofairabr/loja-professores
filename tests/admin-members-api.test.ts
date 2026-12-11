import { beforeEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import { getRecordBySlug } from '../server/products';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

let app: Express;
let db: ReturnType<typeof createTestApp>['db'];
let productId: string;

beforeEach(() => {
  ({ app, db } = createTestApp());
  productId = getRecordBySlug(db, 'matematica-8ano-funcoes')!.id;
});

describe('painel de membros no admin', () => {
  it('exige sessão de administrador', async () => {
    await request(app).get('/api/admin/overview').expect(401);
    await request(app).post('/api/admin/entitlements/grant').send({ productId }).expect(401);
  });

  it('lista membros, pedidos e produtos', async () => {
    const agent = await loginAsAdmin(app);
    const res = await agent.get('/api/admin/overview').expect(200);

    expect(Array.isArray(res.body.members)).toBe(true);
    expect(Array.isArray(res.body.orders)).toBe(true);
    expect(res.body.products.some((item: { id: string }) => item.id === productId)).toBe(true);
  });

  it('libera acesso por e-mail criando o membro', async () => {
    const agent = await loginAsAdmin(app);
    const res = await agent
      .post('/api/admin/entitlements/grant')
      .set(ADMIN_HEADERS)
      .send({ email: 'Mae.Exemplo@Escola.com', productId })
      .expect(201);

    expect(res.body).toMatchObject({ granted: true, productId });

    const overview = await agent.get('/api/admin/overview').expect(200);
    const member = overview.body.members.find(
      (item: { email: string }) => item.email === 'mae.exemplo@escola.com',
    );
    expect(member).toBeTruthy();
    expect(member.entitlementsCount).toBe(1);

    const ent = await agent.get(`/api/admin/members/${member.id}/entitlements`).expect(200);
    expect(ent.body.entitlements).toHaveLength(1);
    expect(ent.body.entitlements[0]).toMatchObject({ product_id: productId });
    expect(ent.body.entitlements[0].productName).toBeTruthy();
  });

  it('não duplica um acesso já liberado', async () => {
    const agent = await loginAsAdmin(app);
    const payload = { email: 'aluna@exemplo.com', productId };
    await agent.post('/api/admin/entitlements/grant').set(ADMIN_HEADERS).send(payload).expect(201);
    const again = await agent
      .post('/api/admin/entitlements/grant')
      .set(ADMIN_HEADERS)
      .send(payload)
      .expect(201);

    expect(again.body.granted).toBe(false);

    const overview = await agent.get('/api/admin/overview').expect(200);
    const member = overview.body.members.find(
      (item: { email: string }) => item.email === 'aluna@exemplo.com',
    );
    expect(member.entitlementsCount).toBe(1);
  });

  it('revoga um acesso liberado', async () => {
    const agent = await loginAsAdmin(app);
    const grant = await agent
      .post('/api/admin/entitlements/grant')
      .set(ADMIN_HEADERS)
      .send({ email: 'revogar@exemplo.com', productId })
      .expect(201);

    const res = await agent
      .post('/api/admin/entitlements/revoke')
      .set(ADMIN_HEADERS)
      .send({ memberId: grant.body.memberId, productId })
      .expect(200);

    expect(res.body).toEqual({ ok: true, revoked: true });

    const ent = await agent
      .get(`/api/admin/members/${grant.body.memberId}/entitlements`)
      .expect(200);
    expect(ent.body.entitlements).toEqual([]);
  });

  it('permite ao membro ativar o acesso com o código do pedido', async () => {
    const agent = await loginAsAdmin(app);
    const grant = await agent
      .post('/api/admin/entitlements/grant')
      .set(ADMIN_HEADERS)
      .send({ email: 'manual@exemplo.com', productId })
      .expect(201);

    const ent = await agent
      .get(`/api/admin/members/${grant.body.memberId}/entitlements`)
      .expect(200);
    const orderId = ent.body.entitlements[0].order_id;

    const memberAgent = request.agent(app);
    await memberAgent
      .post('/api/members/set-password')
      .send({ email: 'manual@exemplo.com', orderId, password: 'senha-forte-123' })
      .expect(200);

    const library = await memberAgent.get('/api/members/library').expect(200);
    expect(library.body.products.map((item: { id: string }) => item.id)).toContain(productId);
  });

  it('recusa liberar produto inexistente', async () => {
    const agent = await loginAsAdmin(app);
    await agent
      .post('/api/admin/entitlements/grant')
      .set(ADMIN_HEADERS)
      .send({ email: 'x@exemplo.com', productId: 'produto-que-nao-existe' })
      .expect(404);
  });

  it('exige o cabeçalho anti-CSRF nas mutações', async () => {
    const agent = await loginAsAdmin(app);
    const res = await agent
      .post('/api/admin/entitlements/grant')
      .send({ email: 'sem-header@exemplo.com', productId });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});

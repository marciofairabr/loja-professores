import { beforeEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import { createProductRecord, getRecordBySlug } from '../server/products';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

let app: Express;
let db: ReturnType<typeof createTestApp>['db'];

beforeEach(() => {
  ({ app, db } = createTestApp());
});

describe('CRUD de produtos no admin', () => {
  it('cria rascunho mínimo', async () => {
    const agent = await loginAsAdmin(app);
    const res = await agent
      .post('/api/admin/products')
      .set(ADMIN_HEADERS)
      .send({ nome: 'Aula de frações', materia: 'matematica', anoEscolar: '6ano' })
      .expect(201);
    expect(res.body).toMatchObject({ status: 'rascunho', slug: 'aula-de-fracoes' });
  });

  it('edita publicado sem despublicar', async () => {
    const agent = await loginAsAdmin(app);
    const existing = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    const res = await agent
      .put(`/api/admin/products/${existing.id}`)
      .set(ADMIN_HEADERS)
      .send({ ...existing, precoCentavos: 4590 })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'publicado', precoCentavos: 4590 });
  });

  it('publica só com dados completos', async () => {
    const agent = await loginAsAdmin(app);
    const draft = createProductRecord(db, {
      nome: 'Rascunho',
      materia: 'historia',
      anoEscolar: '7ano',
    });
    const bad = await agent
      .post(`/api/admin/products/${draft.id}/publicar`)
      .set(ADMIN_HEADERS)
      .expect(422);
    expect(bad.body.issues.length).toBeGreaterThan(0);
  });

  it('publicar coloca no catálogo e despublicar retira', async () => {
    const agent = await loginAsAdmin(app);
    const existing = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    await agent
      .post(`/api/admin/products/${existing.id}/despublicar`)
      .set(ADMIN_HEADERS)
      .expect(200);
    await request(app).get(`/api/products/${existing.slug}`).expect(404);
    await agent.post(`/api/admin/products/${existing.id}/publicar`).set(ADMIN_HEADERS).expect(200);
    await request(app).get(`/api/products/${existing.slug}`).expect(200);
  });

  it('slug duplicado responde 409', async () => {
    const agent = await loginAsAdmin(app);
    await agent
      .post('/api/admin/products')
      .set(ADMIN_HEADERS)
      .send({
        nome: 'Outra',
        slug: 'matematica-8ano-funcoes',
        materia: 'matematica',
        anoEscolar: '8ano',
      })
      .expect(409);
  });

  it('lista todos os status para o admin', async () => {
    const agent = await loginAsAdmin(app);
    createProductRecord(db, { nome: 'Só rascunho', materia: 'ingles', anoEscolar: 'medio' });
    const res = await agent.get('/api/admin/products').expect(200);
    expect(res.body).toHaveLength(10);
  });

  it('arquiva e não mostra no catálogo', async () => {
    const agent = await loginAsAdmin(app);
    const existing = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    const res = await agent
      .post(`/api/admin/products/${existing.id}/arquivar`)
      .set(ADMIN_HEADERS)
      .expect(200);
    expect(res.body.status).toBe('arquivado');
    await request(app).get(`/api/products/${existing.slug}`).expect(404);
  });

  it('exclui rascunho e devolve 204', async () => {
    const agent = await loginAsAdmin(app);
    const draft = createProductRecord(db, {
      nome: 'Descartável',
      materia: 'ciencias',
      anoEscolar: '6ano',
    });
    await agent.delete(`/api/admin/products/${draft.id}`).set(ADMIN_HEADERS).expect(204);
    await agent.get(`/api/admin/products/${draft.id}`).expect(404);
  });

  it('não exclui produto já vendido', async () => {
    const agent = await loginAsAdmin(app);
    const existing = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    const order = await request(app)
      .post('/api/orders')
      .send({ productIds: [existing.id] })
      .expect(201);
    expect(order.body.purchases.length).toBeGreaterThan(0);
    await agent.delete(`/api/admin/products/${existing.id}`).set(ADMIN_HEADERS).expect(409);
  });
});

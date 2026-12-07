import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createLoginRateLimiter } from '../server/adminAuth';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

describe('autenticação do admin', () => {
  it('rejeita senha errada e aceita a correta', async () => {
    const { app } = createTestApp();
    await request(app).post('/api/admin/login').send({ password: 'errada' }).expect(401);
    const agent = await loginAsAdmin(app);
    const me = await agent.get('/api/admin/me').expect(200);
    expect(me.body).toEqual({ authenticated: true });
  });

  it('me responde 401 sem sessão', async () => {
    const { app } = createTestApp();
    await request(app).get('/api/admin/me').expect(401);
  });

  it('logout invalida a sessão', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);
    await agent.post('/api/admin/logout').set(ADMIN_HEADERS).expect(204);
    await agent.get('/api/admin/me').expect(401);
  });

  it('limita 5 tentativas por 15 minutos', () => {
    let now = 0;
    const limiter = createLoginRateLimiter({ now: () => now });
    for (let i = 0; i < 5; i++) {
      expect(limiter.allowed('1.1.1.1')).toBe(true);
      limiter.fail('1.1.1.1');
    }
    expect(limiter.allowed('1.1.1.1')).toBe(false);
    now = 15 * 60 * 1000 + 1;
    expect(limiter.allowed('1.1.1.1')).toBe(true);
  });

  it('bloqueia login após 5 erros', async () => {
    const { app } = createTestApp();
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/admin/login').send({ password: 'errada' }).expect(401);
    }
    await request(app).post('/api/admin/login').send({ password: 'errada' }).expect(429);
  });

  it('mutações exigem header e Origin válido', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);
    await agent.post('/api/admin/products').send({}).expect(403);
    await agent
      .post('/api/admin/products')
      .set('x-admin-request', '1')
      .set('Origin', 'http://evil.test')
      .send({})
      .expect(403);
  });
});

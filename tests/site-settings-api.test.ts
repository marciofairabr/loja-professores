import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

describe('configurações do site (modo seguro do catálogo)', () => {
  it('começa ligado no endpoint público', async () => {
    const { app } = createTestApp();
    const response = await request(app).get('/api/site-settings').expect(200);

    expect(response.body).toEqual({ catalogAddGoesToCheckout: true });
  });

  it('exige sessão de administrador para salvar', async () => {
    const { app } = createTestApp();

    await request(app)
      .put('/api/admin/site-settings')
      .set(ADMIN_HEADERS)
      .send({ catalogAddGoesToCheckout: false })
      .expect(401);
  });

  it('salva desligado e reflete no endpoint público; rejeita corpo inválido', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);

    const saved = await agent
      .put('/api/admin/site-settings')
      .set(ADMIN_HEADERS)
      .send({ catalogAddGoesToCheckout: false })
      .expect(200);
    expect(saved.body).toEqual({ catalogAddGoesToCheckout: false });

    const pub = await request(app).get('/api/site-settings').expect(200);
    expect(pub.body).toEqual({ catalogAddGoesToCheckout: false });

    await agent
      .put('/api/admin/site-settings')
      .set(ADMIN_HEADERS)
      .send({})
      .expect(400);
  });
});

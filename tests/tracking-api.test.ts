import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

const validSettings = {
  metaPixelId: '123456789012345',
  metaAtivo: true,
  googleAdsId: 'AW-123456789',
  googleAdsRotulo: 'AbC123xyz',
  googleAdsAtivo: true,
  ga4Id: 'G-ABCD1234',
  ga4Ativo: true,
};

describe('rastreamento', () => {
  it('começa desligado no endpoint público', async () => {
    const { app } = createTestApp();
    const response = await request(app).get('/api/tracking').expect(200);

    expect(response.body).toEqual({ metaPixelId: null, googleAds: null, ga4Id: null });
  });

  it('exige sessão de administrador para ler e salvar', async () => {
    const { app } = createTestApp();

    await request(app).get('/api/admin/tracking').expect(401);
    await request(app)
      .put('/api/admin/tracking')
      .set(ADMIN_HEADERS)
      .send(validSettings)
      .expect(401);
  });

  it('salva as configurações e reflete apenas o que está ativo no público', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);

    const saved = await agent
      .put('/api/admin/tracking')
      .set(ADMIN_HEADERS)
      .send(validSettings)
      .expect(200);

    expect(saved.body).toMatchObject(validSettings);
    expect(saved.body.atualizadoEm).toEqual(expect.any(String));

    const publicView = await request(app).get('/api/tracking').expect(200);
    expect(publicView.body).toEqual({
      metaPixelId: validSettings.metaPixelId,
      googleAds: { id: validSettings.googleAdsId, rotulo: validSettings.googleAdsRotulo },
      ga4Id: validSettings.ga4Id,
    });

    const adminView = await agent.get('/api/admin/tracking').expect(200);
    expect(adminView.body).toMatchObject(validSettings);
  });

  it('não expõe identificadores de provedores desativados', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);

    await agent
      .put('/api/admin/tracking')
      .set(ADMIN_HEADERS)
      .send({ ...validSettings, metaAtivo: false, googleAdsAtivo: false, ga4Ativo: false })
      .expect(200);

    const response = await request(app).get('/api/tracking').expect(200);
    expect(response.body).toEqual({ metaPixelId: null, googleAds: null, ga4Id: null });
  });

  it('recusa identificadores inválidos', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);

    const response = await agent
      .put('/api/admin/tracking')
      .set(ADMIN_HEADERS)
      .send({ ...validSettings, metaPixelId: 'pixel-abc', ga4Id: 'UA-123' })
      .expect(400);

    expect(response.body.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['metaPixelId'] }),
        expect.objectContaining({ path: ['ga4Id'] }),
      ]),
    );
  });

  it('exige identificador quando o provedor está ativo', async () => {
    const { app } = createTestApp();
    const agent = await loginAsAdmin(app);

    const response = await agent
      .put('/api/admin/tracking')
      .set(ADMIN_HEADERS)
      .send({ ...validSettings, metaPixelId: '', metaAtivo: true })
      .expect(400);

    expect(response.body.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ['metaPixelId'] })]),
    );
  });
});

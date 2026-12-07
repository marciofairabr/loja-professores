import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app';
import { loadConfig } from '../server/config';
import { createDatabase, migrate } from '../server/db';
import { seedCatalog } from '../server/products';

let app: ReturnType<typeof createApp>;
let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  db = createDatabase(':memory:');
  migrate(db);
  seedCatalog(db);
  app = createApp({
    db,
    config: loadConfig({ PAYMENT_MODE: 'demo', DEMO_SECRET: 'd' } as NodeJS.ProcessEnv),
  });
});

describe('fluxo demo', () => {
  it('compra mista vai de pendente a parcial e pago', async () => {
    const created = await request(app)
      .post('/api/orders')
      .send({ productIds: ['matematica-8ano-funcoes', 'portugues-9ano-redacao'] })
      .expect(201);
    const { id, purchases } = created.body;
    expect(created.body.status).toBe('pendente');

    const first = await request(app)
      .post(`/api/demo/orders/${id}/purchases/${purchases[0].id}/pay`)
      .expect(200);
    expect(first.body.status).toBe('parcial');

    const second = await request(app)
      .post(`/api/demo/orders/${id}/purchases/${purchases[1].id}/pay`)
      .expect(200);
    expect(second.body.status).toBe('pago');

    const view = await request(app).get(`/api/orders/${id}`).expect(200);
    expect(view.body.purchases.map((purchase: { status: string }) => purchase.status)).toEqual([
      'pago',
      'pago',
    ]);
  });

  it('pagamento demo repetido não duplica compra', async () => {
    const created = await request(app)
      .post('/api/orders')
      .send({ productIds: ['matematica-8ano-funcoes'] })
      .expect(201);
    const { id, purchases } = created.body;
    await request(app).post(`/api/demo/orders/${id}/purchases/${purchases[0].id}/pay`).expect(200);
    await request(app).post(`/api/demo/orders/${id}/purchases/${purchases[0].id}/pay`).expect(200);
    expect(db.prepare('select count(*) as n from purchases').get()).toEqual({ n: 1 });
  });

  it('rota demo não existe em live', async () => {
    const liveDb = createDatabase(':memory:');
    migrate(liveDb);
    const live = createApp({
      db: liveDb,
      config: loadConfig({
        PAYMENT_MODE: 'live',
        KIWIFY_WEBHOOK_SECRET: 'k',
        HOTMART_HOTTOK: 'h',
        ADMIN_PASSWORD: 'senha-de-admin-forte',
      } as NodeJS.ProcessEnv),
    });
    await request(live).post('/api/demo/orders/x/purchases/y/pay').expect(404);
  });

  it('pedido inexistente responde 404', async () => {
    await request(app).get('/api/orders/nao-existe').expect(404);
  });
});

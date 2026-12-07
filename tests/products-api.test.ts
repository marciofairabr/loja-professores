import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app';
import { loadConfig } from '../server/config';
import { createDatabase, migrate } from '../server/db';
import { createOrder } from '../server/orders';
import {
  createProductRecord,
  getRecordBySlug,
  seedCatalog,
  updateProductRecord,
} from '../server/products';

function makeApp() {
  const db = createDatabase(':memory:');
  migrate(db);
  seedCatalog(db);
  const app = createApp({
    db,
    config: loadConfig({ PAYMENT_MODE: 'demo', DEMO_SECRET: 'd' } as NodeJS.ProcessEnv),
  });
  return { db, app };
}

describe('API pública de produtos', () => {
  it('lista só publicados e esconde caminhos privados', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/products').expect(200);
    expect(res.body).toHaveLength(9);
    expect(JSON.stringify(res.body)).not.toContain('arquivoConteudo');
    expect(JSON.stringify(res.body)).not.toContain('amostraConteudo');
    expect(JSON.stringify(res.body)).not.toContain('ebook-planejamento-semanal.txt');
  });

  it('rascunho não aparece nem por slug', async () => {
    const { db, app } = makeApp();
    const draft = createProductRecord(db, {
      nome: 'Segredo',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    const list = await request(app).get('/api/products').expect(200);
    expect(list.body.map((product: { id: string }) => product.id)).not.toContain(draft.id);
    await request(app).get(`/api/products/${draft.slug}`).expect(404);
  });

  it('pedido usa o preço atual do banco e rejeita rascunho', () => {
    const { db } = makeApp();
    const product = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    updateProductRecord(db, product.id, { ...product, precoCentavos: 4590 });

    expect(createOrder(db, { productIds: [product.id] }).totalCents).toBe(4590);

    const draft = createProductRecord(db, {
      nome: 'Rascunho',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    expect(() => createOrder(db, { productIds: [draft.id] })).toThrow();
  });
});

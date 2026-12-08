import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createSession, grantEntitlement, upsertMemberFromPurchase } from '../server/members';
import { createOrder } from '../server/orders';
import { getRecordBySlug, updateProductRecord } from '../server/products';
import { createTestApp, type TestApp } from './helpers/app';

let testApp: TestApp;

beforeEach(() => {
  testApp = createTestApp();
});

function prepareProductWithFile() {
  const product = getRecordBySlug(testApp.db, 'matematica-8ano-funcoes')!;
  const pdfDir = join(testApp.config.uploadDir, 'pdfs');
  mkdirSync(pdfDir, { recursive: true });
  writeFileSync(join(pdfDir, 'x.pdf'), '%PDF-1.4\n%%EOF');
  updateProductRecord(testApp.db, product.id, {
    ...product,
    arquivoConteudo: 'uploads/pdfs/x.pdf',
  });
  return product;
}

function prepareMemberWithEntitlement(productId: string) {
  const member = upsertMemberFromPurchase(testApp.db, { email: 'professora@exemplo.com' });
  const order = createOrder(testApp.db, { productIds: [productId] });
  grantEntitlement(testApp.db, {
    memberId: member.id,
    productId,
    orderId: order.id,
    purchaseId: order.purchases[0].id,
  });
  return { member, session: createSession(testApp.db, member.id) };
}

describe('download de membro', () => {
  it('entrega o PDF para quem tem acesso', async () => {
    const product = prepareProductWithFile();
    const { session } = prepareMemberWithEntitlement(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/download/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-type']).toMatch(/application\/pdf/);
  });

  it('recusa sem sessão', async () => {
    const product = prepareProductWithFile();
    await request(testApp.app).get(`/api/members/download/${product.id}`).expect(401);
  });

  it('recusa sem entitlement', async () => {
    const product = prepareProductWithFile();
    const member = upsertMemberFromPurchase(testApp.db, { email: 'sem-compra@exemplo.com' });
    const session = createSession(testApp.db, member.id);
    await request(testApp.app)
      .get(`/api/members/download/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(403);
  });

  it('responde 404 quando o arquivo sumiu do disco', async () => {
    const product = getRecordBySlug(testApp.db, 'matematica-8ano-funcoes')!;
    updateProductRecord(testApp.db, product.id, {
      ...product,
      arquivoConteudo: 'uploads/pdfs/nao-existe.pdf',
    });
    const { session } = prepareMemberWithEntitlement(product.id);

    await request(testApp.app)
      .get(`/api/members/download/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(404);
  });
});

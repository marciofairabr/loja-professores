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

function writePdf(name: string, content = '%PDF-1.4\n%%EOF'): string {
  const dir = join(testApp.config.uploadDir, 'pdfs');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), content);
  return `uploads/pdfs/${name}`;
}

function prepareProduct() {
  const product = getRecordBySlug(testApp.db, 'matematica-8ano-funcoes')!;
  updateProductRecord(testApp.db, product.id, {
    ...product,
    arquivoConteudo: writePdf('legado.pdf', '%PDF-1.4\nlegado'),
    arquivosConteudo: [
      { caminho: writePdf('plano-a.pdf', '%PDF-1.4\nplano-a'), nome: 'Plano A.pdf' },
      { caminho: writePdf('plano-b.pdf', '%PDF-1.4\nplano-b'), nome: 'Plano B.pdf' },
    ],
  });
  return getRecordBySlug(testApp.db, 'matematica-8ano-funcoes')!;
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

describe('arquivos do material na área de membros', () => {
  it('lista todos os arquivos, incluindo o PDF legado', async () => {
    const product = prepareProduct();
    const { session } = prepareMemberWithEntitlement(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/content/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.body.arquivos).toHaveLength(3);
    expect(res.body.arquivos.map((file: { nome: string }) => file.nome)).toEqual([
      'legado.pdf',
      'Plano A.pdf',
      'Plano B.pdf',
    ]);
    expect(res.body.arquivos[1].downloadUrl).toBe(`/api/members/download/${product.id}/1`);
    expect(res.body.arquivos[1].tamanho).toBeGreaterThan(0);
  });

  it('entrega cada arquivo pelo índice', async () => {
    const product = prepareProduct();
    const { session } = prepareMemberWithEntitlement(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/download/${product.id}/1`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toContain('Plano A.pdf');
    expect(Buffer.from(res.body).toString('latin1')).toContain('plano-a');
  });

  it('mantém o download antigo servindo o primeiro arquivo', async () => {
    const product = prepareProduct();
    const { session } = prepareMemberWithEntitlement(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/download/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-disposition']).toContain('legado.pdf');
  });

  it('recusa índice inexistente e índice inválido', async () => {
    const product = prepareProduct();
    const { session } = prepareMemberWithEntitlement(product.id);

    await request(testApp.app)
      .get(`/api/members/download/${product.id}/9`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(404);

    await request(testApp.app)
      .get(`/api/members/download/${product.id}/abc`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(400);
  });

  it('exige entitlement para listar e baixar', async () => {
    const product = prepareProduct();
    const member = upsertMemberFromPurchase(testApp.db, { email: 'sem-compra@exemplo.com' });
    const session = createSession(testApp.db, member.id);

    await request(testApp.app)
      .get(`/api/members/content/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(403);

    await request(testApp.app)
      .get(`/api/members/download/${product.id}/1`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(403);
  });

  it('marca temArquivo na biblioteca quando só há arquivos novos', async () => {
    const product = getRecordBySlug(testApp.db, 'matematica-8ano-funcoes')!;
    updateProductRecord(testApp.db, product.id, {
      ...product,
      arquivoConteudo: null,
      arquivosConteudo: [
        { caminho: writePdf('novo.pdf'), nome: 'Novo material.pdf' },
      ],
    });
    const { session } = prepareMemberWithEntitlement(product.id);

    const res = await request(testApp.app)
      .get('/api/members/library')
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    const item = res.body.products.find((entry: { id: string }) => entry.id === product.id);
    expect(item.temArquivo).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('uploads/pdfs');
  });
});

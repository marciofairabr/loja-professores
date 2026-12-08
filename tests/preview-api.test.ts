import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import { signPreviewToken } from '../server/preview';
import { createProductRecord, getRecordBySlug, updateProductRecord } from '../server/products';
import { createTestApp, loginAsAdmin } from './helpers/app';

let app: Express;
let db: ReturnType<typeof createTestApp>['db'];
let uploadDir: string;

beforeEach(() => {
  ({ app, db, config: { uploadDir } } = createTestApp());
});

describe('prévia do ebook', () => {
  it('devolve resumo, imagens e pdf assinado', async () => {
    const product = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    updateProductRecord(db, product.id, {
      ...product,
      resumo: 'Uma prévia completa.',
      imagensPreview: ['/uploads/galeria/a.png'],
      amostraConteudo: 'uploads/amostras/x.pdf',
    });

    const res = await request(app).get(`/api/products/${product.slug}/preview`).expect(200);
    expect(res.body.resumo).toBe('Uma prévia completa.');
    expect(res.body.imagens).toEqual(['/uploads/galeria/a.png']);
    expect(res.body.pdf.url).toMatch(/^\/api\/products\/.+\/preview\.pdf\?t=/);
    expect(res.body.pdf.paginas).toBe(3);
  });

  it('não expõe pdf sem amostra nem flag', async () => {
    const product = getRecordBySlug(db, 'portugues-9ano-redacao')!;
    const res = await request(app).get(`/api/products/${product.slug}/preview`).expect(200);
    expect(res.body.pdf).toBeNull();
  });

  it('usa o arquivo completo quando a flag está ligada', async () => {
    const product = getRecordBySlug(db, 'ciencias-7ano-ecossistemas')!;
    updateProductRecord(db, product.id, {
      ...product,
      arquivoConteudo: 'uploads/pdfs/completo.pdf',
      previaArquivoCompleto: true,
    });
    const res = await request(app).get(`/api/products/${product.slug}/preview`).expect(200);
    expect(res.body.pdf).not.toBeNull();
  });

  it('token inválido ou expirado responde 403', async () => {
    const product = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    await request(app).get(`/api/products/${product.id}/preview.pdf?t=999.fake`).expect(403);
    const expired = signPreviewToken(
      product.id,
      'test-preview',
      new Date(Date.now() - 10 * 60 * 1000),
    );
    await request(app).get(`/api/products/${product.id}/preview.pdf?t=${expired}`).expect(403);
  });

  it('entrega o PDF da amostra com token válido', async () => {
    const product = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    updateProductRecord(db, product.id, { ...product, amostraConteudo: 'uploads/amostras/x.pdf' });
    mkdirSync(join(uploadDir, 'amostras'), { recursive: true });
    writeFileSync(join(uploadDir, 'amostras', 'x.pdf'), '%PDF-1.4\n%%EOF');

    const preview = await request(app).get(`/api/products/${product.slug}/preview`).expect(200);
    const token = new URL(preview.body.pdf.url, 'http://localhost').searchParams.get('t');
    const pdf = await request(app)
      .get(`/api/products/${product.id}/preview.pdf?t=${token}`)
      .expect(200);
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/);
  });

  it('rascunho não tem prévia pública, mas admin vê', async () => {
    const draft = createProductRecord(db, {
      nome: 'Rascunho',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    await request(app).get(`/api/products/${draft.slug}/preview`).expect(404);
    const agent = await loginAsAdmin(app);
    const res = await agent.get(`/api/admin/products/${draft.id}/preview`).expect(200);
    expect(res.body.pdf).toBeNull();
  });
});

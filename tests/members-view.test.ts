import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import * as XLSX from 'xlsx';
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

function writeMedia(name: string, data: Buffer | string): string {
  const dir = join(testApp.config.uploadDir, 'midias');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), data);
  return `uploads/midias/${name}`;
}

function writePdf(name: string): string {
  const dir = join(testApp.config.uploadDir, 'pdfs');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), '%PDF-1.4\n%%EOF');
  return `uploads/pdfs/${name}`;
}

function docxBuffer(bodyText: string): Buffer {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${bodyText}</w:t></w:r></w:p></w:body></w:document>`;
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': strToU8(contentTypes),
      '_rels/.rels': strToU8(rels),
      'word/document.xml': strToU8(document),
    }),
  );
}

function odtBuffer(bodyText: string): Buffer {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
<office:body><office:text><text:p>${bodyText}</text:p></office:text></office:body>
</office:document-content>`;
  return Buffer.from(zipSync({ 'content.xml': strToU8(xml) }));
}

function prepareProduct(files: { caminho: string; nome: string }[]) {
  const product = getRecordBySlug(testApp.db, 'matematica-8ano-funcoes')!;
  updateProductRecord(testApp.db, product.id, {
    ...product,
    arquivoConteudo: null,
    arquivosConteudo: files,
  });
  return product;
}

function prepareMember(productId: string, status: 'liberado' | 'pendente' = 'liberado') {
  const member = upsertMemberFromPurchase(testApp.db, { email: 'aluna@exemplo.com' });
  const order = createOrder(testApp.db, { productIds: [productId] });
  grantEntitlement(testApp.db, {
    memberId: member.id,
    productId,
    orderId: order.id,
    purchaseId: order.purchases[0].id,
    status,
    releaseAt: status === 'pendente' ? new Date(Date.now() + 7 * 86400000).toISOString() : null,
  });
  return { member, session: createSession(testApp.db, member.id) };
}

describe('visualização de arquivos na área de membros', () => {
  it('lista o tipo e a URL de visualização de cada arquivo', async () => {
    const product = prepareProduct([
      { caminho: writePdf('material.pdf'), nome: 'Material.pdf' },
      { caminho: writeMedia('video.mp4', Buffer.concat([Buffer.from('0000'), Buffer.from('ftypisom'), Buffer.from([0, 0, 0, 0])])), nome: 'Aula.mp4' },
      { caminho: writeMedia('plano.docx', docxBuffer('Plano de aula')), nome: 'Plano.docx' },
      { caminho: writeMedia('notas.csv', 'nome,nota\nAna,10\n'), nome: 'notas.csv' },
    ]);
    const { session } = prepareMember(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/content/${product.id}`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.body.arquivos.map((file: { tipo: string }) => file.tipo)).toEqual([
      'pdf',
      'video',
      'document',
      'spreadsheet',
    ]);
    expect(res.body.arquivos[0].viewUrl).toBe(`/api/members/view/${product.id}/0`);
  });

  it('serve o PDF inline', async () => {
    const product = prepareProduct([{ caminho: writePdf('material.pdf'), nome: 'Material.pdf' }]);
    const { session } = prepareMember(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/view/${product.id}/0`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/inline/);
  });

  it('converte documento DOCX em HTML', async () => {
    const product = prepareProduct([
      { caminho: writeMedia('plano.docx', docxBuffer('Conteudo do plano de aula')), nome: 'Plano.docx' },
    ]);
    const { session } = prepareMember(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/view/${product.id}/0`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('Conteudo do plano de aula');
  });

  it('converte documento ODT em HTML', async () => {
    const product = prepareProduct([
      { caminho: writeMedia('texto.odt', odtBuffer('Texto do OpenOffice')), nome: 'Texto.odt' },
    ]);
    const { session } = prepareMember(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/view/${product.id}/0`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('Texto do OpenOffice');
  });

  it('converte planilha XLSX em tabela HTML', async () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Aluno', 'Nota'],
      ['Ana', 10],
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'Turma');
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' }) as Buffer;

    const product = prepareProduct([
      { caminho: writeMedia('notas.xlsx', buffer), nome: 'Notas.xlsx' },
    ]);
    const { session } = prepareMember(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/view/${product.id}/0`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('<table>');
    expect(res.text).toContain('Ana');
  });

  it('converte CSV em tabela HTML', async () => {
    const product = prepareProduct([
      { caminho: writeMedia('notas.csv', 'Aluno,Nota\nBia,9\n'), nome: 'Notas.csv' },
    ]);
    const { session } = prepareMember(product.id);

    const res = await request(testApp.app)
      .get(`/api/members/view/${product.id}/0`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(200);

    expect(res.text).toContain('<table>');
    expect(res.text).toContain('Bia');
  });

  it('bloqueia a visualização quando o acesso ainda está pendente', async () => {
    const product = prepareProduct([{ caminho: writePdf('material.pdf'), nome: 'Material.pdf' }]);
    const { session } = prepareMember(product.id, 'pendente');

    await request(testApp.app)
      .get(`/api/members/view/${product.id}/0`)
      .set('Cookie', `ap_session=${session.token}`)
      .expect(403);
  });

  it('exige sessão para visualizar', async () => {
    const product = prepareProduct([{ caminho: writePdf('material.pdf'), nome: 'Material.pdf' }]);
    await request(testApp.app).get(`/api/members/view/${product.id}/0`).expect(401);
  });
});

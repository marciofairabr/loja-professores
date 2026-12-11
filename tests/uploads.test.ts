import { beforeEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

let app: Express;

beforeEach(() => {
  ({ app } = createTestApp());
});

describe('uploads do admin', () => {
  it('aceita PNG e devolve URL pública', async () => {
    const agent = await loginAsAdmin(app);
    const res = await agent
      .post('/api/admin/uploads?kind=capas')
      .set(ADMIN_HEADERS)
      .attach('file', PNG, { filename: 'capa.png', contentType: 'image/png' })
      .expect(201);
    expect(res.body.url).toMatch(/^\/uploads\/capas\/[0-9a-f-]+\.png$/);
    expect(res.body.path).toMatch(/^uploads\/capas\/[0-9a-f-]+\.png$/);
    expect(res.body.path).not.toContain('capa.png');
  });

  it('recusa HTML disfarçado de PNG', async () => {
    const agent = await loginAsAdmin(app);
    await agent
      .post('/api/admin/uploads?kind=capas')
      .set(ADMIN_HEADERS)
      .attach('file', Buffer.from('<svg onload="alert(1)"></svg>'), {
        filename: 'x.png',
        contentType: 'image/png',
      })
      .expect(415);
  });

  it('PDF vai para pdfs com url nula e PDF em capas é recusado', async () => {
    const agent = await loginAsAdmin(app);
    const pdf = Buffer.from('%PDF-1.4\n%%EOF');
    const ok = await agent
      .post('/api/admin/uploads?kind=pdfs')
      .set(ADMIN_HEADERS)
      .attach('file', pdf, { filename: 'x.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(ok.body).toMatchObject({ url: null });
    expect(ok.body.path).toMatch(/^uploads\/pdfs\/[0-9a-f-]+\.pdf$/);

    await agent
      .post('/api/admin/uploads?kind=capas')
      .set(ADMIN_HEADERS)
      .attach('file', pdf, { filename: 'x.png', contentType: 'image/png' })
      .expect(415);
  });

  it('aceita vídeos, documentos e planilhas em midias', async () => {
    const agent = await loginAsAdmin(app);
    const zipMagic = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00]);

    const doc = await agent
      .post('/api/admin/uploads?kind=midias')
      .set(ADMIN_HEADERS)
      .attach('file', zipMagic, { filename: 'plano.docx' })
      .expect(201);
    expect(doc.body.url).toBeNull();
    expect(doc.body.path).toMatch(/^uploads\/midias\/[0-9a-f-]+\.docx$/);

    const video = Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom')]);
    const vid = await agent
      .post('/api/admin/uploads?kind=midias')
      .set(ADMIN_HEADERS)
      .attach('file', video, { filename: 'aula.mp4', contentType: 'video/mp4' })
      .expect(201);
    expect(vid.body.path).toMatch(/\.mp4$/);

    const csv = await agent
      .post('/api/admin/uploads?kind=midias')
      .set(ADMIN_HEADERS)
      .attach('file', Buffer.from('nome,nota\nAna,10\n'), { filename: 'notas.csv' })
      .expect(201);
    expect(csv.body.path).toMatch(/\.csv$/);

    await agent
      .post('/api/admin/uploads?kind=midias')
      .set(ADMIN_HEADERS)
      .attach('file', zipMagic, { filename: 'falso.mp4', contentType: 'video/mp4' })
      .expect(415);
  });

  it('recusa kind inválido com 400', async () => {
    const agent = await loginAsAdmin(app);
    await agent
      .post('/api/admin/uploads?kind=qualquer')
      .set(ADMIN_HEADERS)
      .attach('file', PNG, { filename: 'capa.png', contentType: 'image/png' })
      .expect(400);
  });

  it('exige autenticação', async () => {
    await requestWithoutSession()
      .post('/api/admin/uploads?kind=capas')
      .set(ADMIN_HEADERS)
      .attach('file', PNG, { filename: 'capa.png', contentType: 'image/png' })
      .expect(401);
  });

  it('recusa arquivo acima do limite com 413', async () => {
    const limited = createTestApp({ maxImageMb: 0.001 });
    const agent = await loginAsAdmin(limited.app);
    await agent
      .post('/api/admin/uploads?kind=capas')
      .set(ADMIN_HEADERS)
      .attach('file', Buffer.alloc(4096), { filename: 'grande.png' })
      .expect(413);
  });

  it('aceita JPEG e WEBP', async () => {
    const agent = await loginAsAdmin(app);
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const jpg = await agent
      .post('/api/admin/uploads?kind=galeria')
      .set(ADMIN_HEADERS)
      .attach('file', jpeg, { filename: 'foto.jpg', contentType: 'image/jpeg' })
      .expect(201);
    expect(jpg.body.url).toMatch(/^\/uploads\/galeria\/[0-9a-f-]+\.jpg$/);

    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
    const webpRes = await agent
      .post('/api/admin/uploads?kind=galeria')
      .set(ADMIN_HEADERS)
      .attach('file', webp, { filename: 'foto.webp', contentType: 'image/webp' })
      .expect(201);
    expect(webpRes.body.url).toMatch(/\.webp$/);
  });
});

function requestWithoutSession() {
  // agent novo, sem cookie de sessão
  return request(app);
}

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ADMIN_HEADERS, createTestApp, loginAsAdmin } from './helpers/app';

const ENV_SETTINGS = {
  smtpHost: 'smtp.exemplo.com',
  smtpPort: 465,
  smtpUser: 'loja@exemplo.com',
  smtpPassword: 'segredo-do-env',
  smtpFrom: 'no-reply@exemplo.com',
};

function storedPassword(appDb: unknown): string | null {
  const db = appDb as {
    prepare: (sql: string) => { get: (...args: unknown[]) => { valor: string } | undefined };
  };
  const row = db.prepare('SELECT valor FROM meta WHERE chave = ?').get('email_settings');
  if (!row) return null;
  return (JSON.parse(row.valor) as { smtpPassword: string }).smtpPassword;
}

describe('configurações de e-mail do admin', () => {
  it('reflete os padrões do ambiente sem nunca devolver a senha', async () => {
    const { app } = createTestApp({ ...ENV_SETTINGS });
    const agent = await loginAsAdmin(app);

    const res = await agent.get('/api/admin/email-settings').expect(200);

    expect(res.body).toEqual({
      smtpHost: 'smtp.exemplo.com',
      smtpPort: 465,
      smtpUser: 'loja@exemplo.com',
      smtpFrom: 'no-reply@exemplo.com',
      hasPassword: true,
    });
    expect(JSON.stringify(res.body)).not.toContain('segredo-do-env');
  });

  it('exige sessão de administrador para ler e salvar', async () => {
    const { app } = createTestApp({ ...ENV_SETTINGS });

    await request(app).get('/api/admin/email-settings').expect(401);
    await request(app)
      .put('/api/admin/email-settings')
      .set(ADMIN_HEADERS)
      .send({ ...ENV_SETTINGS, smtpPassword: '' })
      .expect(401);
  });

  it('salva alterações mantendo a senha quando o campo vem em branco', async () => {
    const { app, db } = createTestApp({ ...ENV_SETTINGS });
    const agent = await loginAsAdmin(app);

    const saved = await agent
      .put('/api/admin/email-settings')
      .set(ADMIN_HEADERS)
      .send({
        smtpHost: 'smtp.novo.com',
        smtpPort: 587,
        smtpUser: 'novo@exemplo.com',
        smtpPassword: '',
        smtpFrom: 'novo@exemplo.com',
      })
      .expect(200);

    expect(saved.body).toMatchObject({
      smtpHost: 'smtp.novo.com',
      smtpPort: 587,
      smtpUser: 'novo@exemplo.com',
      smtpFrom: 'novo@exemplo.com',
      hasPassword: true,
    });
    expect(storedPassword(db)).toBe('segredo-do-env');
  });

  it('atualiza a senha quando uma nova é enviada e rejeita porta inválida', async () => {
    const { app, db } = createTestApp({ ...ENV_SETTINGS });
    const agent = await loginAsAdmin(app);

    await agent
      .put('/api/admin/email-settings')
      .set(ADMIN_HEADERS)
      .send({ ...ENV_SETTINGS, smtpPassword: 'nova-senha-secreta' })
      .expect(200);
    expect(storedPassword(db)).toBe('nova-senha-secreta');

    await agent
      .put('/api/admin/email-settings')
      .set(ADMIN_HEADERS)
      .send({ ...ENV_SETTINGS, smtpPort: 0 })
      .expect(400);
  });
});

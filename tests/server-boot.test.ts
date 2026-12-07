import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app';
import { loadConfig } from '../server/config';
import { createDatabase, migrate } from '../server/db';

function app() {
  const config = loadConfig({ PAYMENT_MODE: 'demo', DEMO_SECRET: 'demo' } as NodeJS.ProcessEnv);
  const db = createDatabase(':memory:');
  migrate(db);
  return createApp({ db, config });
}

describe('boot', () => {
  it('responde health com o modo', async () => {
    const res = await request(app()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, mode: 'demo' });
  });

  it('cria as tabelas', () => {
    const db = createDatabase(':memory:');
    migrate(db);
    const names = (db.prepare("select name from sqlite_master where type='table'").all() as { name: string }[]).map(
      (row) => row.name,
    );
    expect(names).toEqual(expect.arrayContaining(['orders', 'purchases', 'unmatched_events']));
  });

  it('live sem segredos recusa subir', () => {
    expect(() => loadConfig({ PAYMENT_MODE: 'live' } as NodeJS.ProcessEnv)).toThrow();
  });

  it('live exige admin forte', () => {
    expect(() =>
      loadConfig({
        PAYMENT_MODE: 'live',
        KIWIFY_WEBHOOK_SECRET: 'k',
        HOTMART_HOTTOK: 'h',
        ADMIN_PASSWORD: 'curta',
      } as NodeJS.ProcessEnv),
    ).toThrow();
  });

  it('demo aplica valores padrão', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.paymentMode).toBe('demo');
    expect(config.port).toBe(3001);
  });
});

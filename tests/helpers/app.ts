import type { Express } from 'express';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../../server/app';
import { loadConfig, type AppConfig } from '../../server/config';
import { createDatabase, migrate } from '../../server/db';
import { seedCatalog } from '../../server/products';

export const ADMIN_PASSWORD = 'test-admin-password-123';
export const ADMIN_HEADERS = {
  'x-admin-request': '1',
  Origin: 'http://localhost:5173',
};

export interface TestApp {
  app: Express;
  db: ReturnType<typeof createDatabase>;
  config: AppConfig;
}

export function createTestApp(overrides: Partial<AppConfig> = {}): TestApp {
  const db = createDatabase(':memory:');
  migrate(db);
  seedCatalog(db);
  const config: AppConfig = {
    ...loadConfig({ PAYMENT_MODE: 'demo', DEMO_SECRET: 'demo-secret' } as NodeJS.ProcessEnv),
    adminPassword: ADMIN_PASSWORD,
    previewSecret: 'test-preview',
    uploadDir: mkdtempSync(join(tmpdir(), 'loja-uploads-')),
    ...overrides,
  };
  const app = createApp({ db, config });
  return { app, db, config };
}

export async function loginAsAdmin(
  app: Express,
  password: string = ADMIN_PASSWORD,
): Promise<ReturnType<typeof request.agent>> {
  const agent = request.agent(app);
  await agent.post('/api/admin/login').send({ password }).expect(200);
  return agent;
}

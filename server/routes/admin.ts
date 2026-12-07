import express, { type Express, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { AppConfig } from '../config';
import {
  ADMIN_COOKIE,
  createAdminSession,
  createLoginRateLimiter,
  destroyAdminSession,
  readAdminToken,
  requireAdmin,
  requireAdminMutation,
  verifyAdminPassword,
} from '../adminAuth';
import { clearCookie, setCookie } from '../cookies';

interface AdminDeps {
  db: DatabaseSync;
  config: AppConfig;
}

const loginSchema = z.object({
  password: z.string().min(1).max(200),
});

export function registerAdminRoutes(app: Express, { db, config }: AdminDeps): void {
  const router = express.Router();
  const limiter = createLoginRateLimiter();

  router.post('/login', (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'senha inválida' });
    }

    const ip = req.ip ?? 'desconhecido';
    if (!limiter.allowed(ip)) {
      return res.status(429).json({ error: 'muitas tentativas; tente novamente mais tarde' });
    }

    if (!verifyAdminPassword(config, parsed.data.password)) {
      limiter.fail(ip);
      return res.status(401).json({ error: 'senha incorreta' });
    }

    limiter.reset(ip);
    const session = createAdminSession(db, config.adminSessionHours);
    setCookie(res, ADMIN_COOKIE, session.token, {
      maxAgeMs: config.adminSessionHours * 60 * 60 * 1000,
    });
    return res.json({ authenticated: true });
  });

  router.use(requireAdmin(db));

  router.get('/me', (_req: Request, res: Response) => {
    res.json({ authenticated: true });
  });

  router.post('/logout', (req: Request, res: Response) => {
    const token = readAdminToken(req);
    if (token) destroyAdminSession(db, token);
    clearCookie(res, ADMIN_COOKIE);
    return res.status(204).end();
  });

  router.use(requireAdminMutation(config));

  app.use('/api/admin', router);
}

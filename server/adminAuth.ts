import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AppConfig } from './config';
import { parseCookies } from './cookies';

export const ADMIN_COOKIE = 'ap_admin';

const PASSWORD_SALT = 'loja-admin';
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function hashPassword(value: string): Buffer {
  return scryptSync(value, PASSWORD_SALT, 32);
}

export function verifyAdminPassword(config: AppConfig, candidate: string): boolean {
  if (!config.adminPassword) return false;
  const expected = hashPassword(config.adminPassword);
  const given = hashPassword(candidate);
  return timingSafeEqual(expected, given);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface AdminSession {
  token: string;
  expiresAt: string;
}

export function createAdminSession(
  db: DatabaseSync,
  hours: number,
  now: Date = new Date(),
): AdminSession {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO admin_sessions (token_hash, criado_em, expira_em) VALUES (?, ?, ?)',
  ).run(hashToken(token), now.toISOString(), expiresAt);
  return { token, expiresAt };
}

export function isAdminSessionValid(
  db: DatabaseSync,
  token: string,
  now: Date = new Date(),
): boolean {
  if (!token) return false;
  const row = db
    .prepare('SELECT token_hash, expira_em FROM admin_sessions WHERE token_hash = ?')
    .get(hashToken(token)) as { token_hash: string; expira_em: string } | undefined;
  if (!row) return false;
  if (new Date(row.expira_em).getTime() <= now.getTime()) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(row.token_hash);
    return false;
  }
  return true;
}

export function destroyAdminSession(db: DatabaseSync, token: string): void {
  if (!token) return;
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(token));
}

export interface LoginRateLimiter {
  allowed(ip: string): boolean;
  fail(ip: string): void;
  reset(ip: string): void;
}

export function createLoginRateLimiter(
  options: { now?: () => number } = {},
): LoginRateLimiter {
  const now = options.now ?? (() => Date.now());
  const attempts = new Map<string, { count: number; first: number }>();

  function current(ip: string) {
    const entry = attempts.get(ip);
    if (!entry) return undefined;
    if (now() - entry.first > RATE_LIMIT_WINDOW_MS) {
      attempts.delete(ip);
      return undefined;
    }
    return entry;
  }

  return {
    allowed(ip) {
      const entry = current(ip);
      return !entry || entry.count < RATE_LIMIT_MAX;
    },
    fail(ip) {
      const entry = current(ip);
      if (!entry) {
        attempts.set(ip, { count: 1, first: now() });
        return;
      }
      entry.count += 1;
    },
    reset(ip) {
      attempts.delete(ip);
    },
  };
}

export function readAdminToken(req: Request): string | undefined {
  return parseCookies(req.header('cookie'))[ADMIN_COOKIE];
}

export function requireAdmin(db: DatabaseSync): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const token = readAdminToken(req);
    if (!token || !isAdminSessionValid(db, token)) {
      return res.status(401).json({ error: 'não autenticado' });
    }
    return next();
  };
}

export function requireAdminMutation(config: AppConfig): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.header('x-admin-request') !== '1') {
      return res.status(403).json({ error: 'requisição de administrador inválida' });
    }

    const origin = req.header('origin');
    if (origin) {
      const host = req.header('host');
      const allowed = new Set<string>([config.corsOrigin]);
      // A origem de desenvolvimento pode ser http:// ou https:// conforme o Vite;
      // aceitar a variante de esquema da origem configurada (mesma origem local).
      if (config.corsOrigin.startsWith('http://')) {
        allowed.add(`https://${config.corsOrigin.slice('http://'.length)}`);
      } else if (config.corsOrigin.startsWith('https://')) {
        allowed.add(`http://${config.corsOrigin.slice('https://'.length)}`);
      }
      if (host) {
        allowed.add(`http://${host}`);
        allowed.add(`https://${host}`);
      }
      if (!allowed.has(origin)) {
        return res.status(403).json({ error: 'origem não permitida' });
      }
    }

    return next();
  };
}

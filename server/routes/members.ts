import type { Express, Request } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { AppConfig } from '../config';
import { getRecordById, listAllRecords } from '../products';
import {
  createSession,
  deleteSession,
  findMemberByEmail,
  getSessionMember,
  grantEntitlement,
  listEntitledProductIds,
  normalizeEmail,
  setMemberPassword,
  upsertMemberFromPurchase,
  verifyPassword,
} from '../members';
import { getPurchaseItems } from '../orders';

interface MemberDeps {
  db: DatabaseSync;
  config: AppConfig;
}

const SESSION_COOKIE = 'ap_session';

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => {
        const idx = part.indexOf('=');
        if (idx < 0) return null;
        return [part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1).trim())];
      })
      .filter((entry): entry is [string, string] => Boolean(entry && entry[0])),
  );
}

function getSessionToken(req: Request): string | undefined {
  const cookies = parseCookies(req.header('cookie'));
  return cookies[SESSION_COOKIE];
}

function setSessionCookie(res: any, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res: any) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

function memberPayload(member: { id: string; email: string; name: string | null }) {
  return { id: member.id, email: member.email, name: member.name };
}

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});

const setPasswordSchema = z.object({
  email: z.string().trim().email(),
  orderId: z.string().min(1),
  password: z.string().min(8).max(100),
});

export function registerMemberRoutes(app: Express, deps: MemberDeps): void {
  app.get('/api/members/me', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });
    return res.json({ member: memberPayload(member) });
  });

  app.post('/api/members/logout', (req, res) => {
    const token = getSessionToken(req);
    if (token) deleteSession(deps.db, token);
    clearSessionCookie(res);
    res.status(204).end();
  });

  app.post('/api/members/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'dados inválidos' });
    const member = findMemberByEmail(deps.db, parsed.data.email);
    if (!member || !verifyPassword(parsed.data.password, member.password_hash)) {
      return res.status(401).json({ error: 'e-mail ou senha incorretos' });
    }
    const session = createSession(deps.db, member.id);
    setSessionCookie(res, session.token);
    return res.json({ member: memberPayload(member) });
  });

  // First-access flow: buyer proves ownership with purchase email + orderId, then sets password.
  app.post('/api/members/set-password', (req, res) => {
    const parsed = setPasswordSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'dados inválidos' });
    const email = normalizeEmail(parsed.data.email);

    const rows = deps.db
      .prepare(
        `SELECT p.* FROM purchases p
         JOIN orders o ON o.id = p.order_id
         WHERE o.id = ? AND lower(o.buyer_email) = ? AND p.status = 'pago'`,
      )
      .all(parsed.data.orderId, email) as any[];

    if (rows.length === 0) {
      return res.status(403).json({ error: 'não encontramos uma compra paga para este e-mail e pedido' });
    }

    const order = deps.db.prepare('SELECT buyer_name FROM orders WHERE id = ?').get(parsed.data.orderId) as
      | { buyer_name: string | null }
      | undefined;
    const member = upsertMemberFromPurchase(deps.db, { email, name: order?.buyer_name ?? null });
    setMemberPassword(deps.db, member.id, parsed.data.password);

    for (const row of rows) {
      const item = getPurchaseItems(row);
      grantEntitlement(deps.db, {
        memberId: member.id,
        productId: item.productId,
        orderId: row.order_id,
        purchaseId: row.id,
      });
    }

    const session = createSession(deps.db, member.id);
    setSessionCookie(res, session.token);
    return res.json({ member: memberPayload(member) });
  });

  app.get('/api/members/library', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });
    const ids = new Set(listEntitledProductIds(deps.db, member.id));
    const products = listAllRecords(deps.db)
      .filter((p) => ids.has(p.id))
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        nome: p.nome,
        descricao: p.descricao,
        imagem: p.imagem,
        materia: p.materia,
        anoEscolar: p.anoEscolar,
        tipo: p.tipo,
        formatoConteudo: p.formatoConteudo ?? 'PDF',
        temArquivo: Boolean(p.arquivoConteudo),
      }));
    return res.json({ member: memberPayload(member), products });
  });

  app.get('/api/members/content/:productId', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });

    const product = getRecordById(deps.db, req.params.productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    const entitled = deps.db
      .prepare('SELECT 1 as ok FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
      .get(member.id, product.id) as { ok: number } | undefined;
    if (!entitled) return res.status(403).json({ error: 'você não tem acesso a este conteúdo' });

    const arquivo = product.arquivoConteudo ?? undefined;
    if (!arquivo) {
      return res.status(404).json({ error: 'arquivo do produto ainda não disponível. Em breve.' });
    }

    return res.json({
      productId: product.id,
      nome: product.nome,
      formato: product.formatoConteudo ?? 'Arquivo',
      downloadUrl: `/api/members/download/${product.id}`,
    });
  });

  app.get('/api/members/download/:productId', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });

    const product = getRecordById(deps.db, req.params.productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    const entitled = deps.db
      .prepare('SELECT 1 as ok FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
      .get(member.id, product.id) as { ok: number } | undefined;
    if (!entitled) return res.status(403).json({ error: 'sem acesso' });

    const arquivo = product.arquivoConteudo ?? undefined;
    if (!arquivo) return res.status(404).json({ error: 'arquivo não disponível' });

    // Files are served from server/content (not public) to enforce entitlement.
    const root = path.join(process.cwd(), 'server', 'content');
    const full = path.normalize(path.join(root, arquivo));
    if (!full.startsWith(path.normalize(root + path.sep))) {
      return res.status(400).json({ error: 'caminho inválido' });
    }
    if (!fs.existsSync(full)) return res.status(404).json({ error: 'arquivo não encontrado no servidor' });
    return res.download(full);
  });
}


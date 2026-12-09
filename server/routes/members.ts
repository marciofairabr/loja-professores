import type { Express, Request } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { z } from 'zod';
import { productFiles, type ProductRecord } from '../../shared/catalog/schema';
import type { AppConfig } from '../config';
import { clearCookie, parseCookies, setCookie } from '../cookies';
import { InvalidFilePathError, resolvePrivatePath } from '../files';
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

function getSessionToken(req: Request): string | undefined {
  const cookies = parseCookies(req.header('cookie'));
  return cookies[SESSION_COOKIE];
}

function setSessionCookie(res: any, token: string) {
  setCookie(res, SESSION_COOKIE, token, {
    maxAgeMs: 30 * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res: any) {
  clearCookie(res, SESSION_COOKIE);
}

function memberPayload(member: { id: string; email: string; name: string | null }) {
  return { id: member.id, email: member.email, name: member.name };
}

function resolveFileSize(config: AppConfig, caminho: string): number | null {
  try {
    return fs.statSync(resolvePrivatePath(caminho, { uploadDir: config.uploadDir })).size;
  } catch {
    return null;
  }
}

function sendProductFile(
  deps: MemberDeps,
  res: any,
  product: ProductRecord,
  index: number,
): void {
  const file = productFiles(product)[index];
  if (!file) {
    res.status(404).json({ error: 'arquivo não encontrado' });
    return;
  }

  let full: string;
  try {
    full = resolvePrivatePath(file.caminho, { uploadDir: deps.config.uploadDir });
  } catch (error) {
    if (error instanceof InvalidFilePathError) {
      res.status(400).json({ error: 'caminho inválido' });
      return;
    }
    throw error;
  }
  if (!fs.existsSync(full)) {
    res.status(404).json({ error: 'arquivo não encontrado no servidor' });
    return;
  }
  res.download(full, file.nome);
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
        temArquivo: productFiles(p).length > 0,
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

    const files = productFiles(product);
    if (files.length === 0) {
      return res.status(404).json({ error: 'arquivo do produto ainda não disponível. Em breve.' });
    }

    return res.json({
      productId: product.id,
      nome: product.nome,
      formato: product.formatoConteudo ?? 'Arquivo',
      arquivos: files.map((file, index) => ({
        nome: file.nome,
        tamanho: resolveFileSize(deps.config, file.caminho),
        downloadUrl: `/api/members/download/${product.id}/${index}`,
      })),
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
    if (productFiles(product).length === 0) {
      return res.status(404).json({ error: 'arquivo não disponível' });
    }

    return sendProductFile(deps, res, product, 0);
  });

  app.get('/api/members/download/:productId/:index', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });

    const product = getRecordById(deps.db, req.params.productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    const entitled = deps.db
      .prepare('SELECT 1 as ok FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
      .get(member.id, product.id) as { ok: number } | undefined;
    if (!entitled) return res.status(403).json({ error: 'sem acesso' });

    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0) {
      return res.status(400).json({ error: 'arquivo inválido' });
    }

    return sendProductFile(deps, res, product, index);
  });
}


import type { Express, Request } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { z } from 'zod';
import { productFiles, type ProductRecord } from '../../shared/catalog/schema';
import type { AppConfig } from '../config';
import { clearCookie, parseCookies, setCookie } from '../cookies';
import { InvalidFilePathError, resolvePrivatePath } from '../files';
import {
  documentPage,
  isStreamable,
  mimeForView,
  renderDocument,
  viewKindFor,
} from '../media';
import { getRecordById, listAllRecords } from '../products';
import {
  createSession,
  deleteSession,
  findMemberByEmail,
  getMemberEntitlement,
  getSessionMember,
  grantEntitlement,
  listEntitledProductIds,
  listMemberEntitlements,
  normalizeEmail,
  releaseDueEntitlements,
  setMemberPassword,
  upsertMemberFromPurchase,
  verifyPassword,
} from '../members';
import { getPurchaseItems } from '../orders';
import { listPendingConversions } from '../purchaseTracking';
import { buildPublicTracking, getTrackingSettings } from '../tracking';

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

function locateProductFile(
  deps: MemberDeps,
  res: any,
  product: ProductRecord,
  index: number,
): { full: string; nome: string } | null {
  const file = productFiles(product)[index];
  if (!file) {
    res.status(404).json({ error: 'arquivo n\u00e3o encontrado' });
    return null;
  }

  let full: string;
  try {
    full = resolvePrivatePath(file.caminho, { uploadDir: deps.config.uploadDir });
  } catch (error) {
    if (error instanceof InvalidFilePathError) {
      res.status(400).json({ error: 'caminho inv\u00e1lido' });
      return null;
    }
    throw error;
  }
  if (!fs.existsSync(full)) {
    res.status(404).json({ error: 'arquivo n\u00e3o encontrado no servidor' });
    return null;
  }
  return { full, nome: file.nome };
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

function resolveReleaseForProduct(
  db: DatabaseSync,
  productId: string,
  plataformaProdutoId: string | undefined,
  now: Date,
): { status: 'pendente' | 'liberado'; releaseAt: string } {
  const byId = db.prepare('SELECT modo_liberacao FROM products WHERE id = ?').get(productId) as
    | { modo_liberacao: string | null }
    | undefined;
  let modo = (byId?.modo_liberacao as 'imediato' | 'apos_7_dias' | null) ?? null;
  if (!modo && plataformaProdutoId) {
    const byPlatform = db
      .prepare('SELECT modo_liberacao FROM products WHERE plataforma_produto_id = ? LIMIT 1')
      .get(plataformaProdutoId) as { modo_liberacao: string | null } | undefined;
    modo = (byPlatform?.modo_liberacao as 'imediato' | 'apos_7_dias' | null) ?? null;
  }
  const resolved = modo ?? 'apos_7_dias';
  if (resolved === 'imediato') {
    return { status: 'liberado', releaseAt: now.toISOString() };
  }
  return {
    status: 'pendente',
    releaseAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function registerMemberRoutes(app: Express, deps: MemberDeps): void {
  app.get('/api/members/me', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });
    return res.json({ member: memberPayload(member) });
  });

  app.get('/api/members/pending-conversions', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });
    const publicSettings = buildPublicTracking(getTrackingSettings(deps.db));
    const orders = listPendingConversions(deps.db, member.email, {
      meta: Boolean(publicSettings.metaPixelId),
      ga4: Boolean(publicSettings.ga4Id),
      ads: Boolean(publicSettings.googleAds?.id && publicSettings.googleAds?.rotulo),
    });
    return res.json({ orders });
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
    const now = new Date();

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
    const member = upsertMemberFromPurchase(deps.db, { email, name: order?.buyer_name ?? null, now });
    setMemberPassword(deps.db, member.id, parsed.data.password, now);

    for (const row of rows) {
      const item = getPurchaseItems(row);
      const release = resolveReleaseForProduct(deps.db, item.productId, item.plataformaProdutoId, now);
      grantEntitlement(deps.db, {
        memberId: member.id,
        productId: item.productId,
        orderId: row.order_id,
        purchaseId: row.id,
        status: release.status,
        releaseAt: release.releaseAt,
        now,
      });
    }

    const session = createSession(deps.db, member.id, now);
    setSessionCookie(res, session.token);
    return res.json({ member: memberPayload(member) });
  });

  // Purchase-email lookup for first-access prefill: the order code is the proof of ownership.
  app.get('/api/members/purchase-email', (req, res) => {
    const notFound = () => res.status(404).json({ error: 'pedido não encontrado para ativação' });

    const orderId = req.query.orderId;
    if (typeof orderId !== 'string' || !orderId.trim()) return notFound();

    const order = deps.db.prepare('SELECT buyer_email FROM orders WHERE id = ?').get(orderId) as
      | { buyer_email: string | null }
      | undefined;
    if (!order) return notFound();

    const purchase = deps.db
      .prepare(
        "SELECT buyer_email FROM purchases WHERE order_id = ? AND status = 'pago' ORDER BY created_at DESC LIMIT 1",
      )
      .get(orderId) as { buyer_email: string | null } | undefined;
    if (!purchase) return notFound();

    const rawEmail = order.buyer_email || purchase.buyer_email;
    if (!rawEmail) return notFound();

    let email: string;
    try {
      email = normalizeEmail(rawEmail);
    } catch {
      return notFound();
    }

    const member = findMemberByEmail(deps.db, email);
    const firstAccess = !member || member.password_hash.startsWith('locked$');
    return res.json({ email, firstAccess });
  });

  app.post('/api/members/cancel', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });

    const now = new Date();
    const entitlement = deps.db
      .prepare(
        'SELECT id, product_id, status, release_at, granted_at FROM entitlements WHERE member_id = ? AND status = ? LIMIT 1',
      )
      .get(member.id, 'pendente') as { id: string; product_id: string; status: string; release_at: string | null; granted_at: string } | undefined;

    if (!entitlement) return res.status(404).json({ error: 'nenhum acesso pendente encontrado' });

    // Verifica se ainda está dentro do prazo de 7 dias a partir da granted_at
    const grantedAt = new Date(entitlement.granted_at);
    const sevenDaysLater = new Date(grantedAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const isWithinWindow = now <= sevenDaysLater;

    if (!isWithinWindow) {
      return res.status(400).json({ error: 'prazo de cancelamento expirado (7 dias após a concessão do acesso)' });
    }

    // Revoga o acesso
    const result = deps.db
      .prepare('DELETE FROM entitlements WHERE id = ?')
      .run(entitlement.id);

    const revoked = result.changes > 0;

    // Também tenta revoger do purchases/orders se houver referência
    if (entitlement.product_id) {
      const purchase = deps.db.prepare('SELECT id, order_id FROM purchases WHERE product_id = ? AND order_id IS NOT NULL').get(entitlement.product_id) as { id: string; order_id: string | null } | undefined;
      if (purchase?.order_id) {
        deps.db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('cancelado', purchase.order_id);
      }
    }

    // Libera eventual release_at marcado para trás (limpeza)
    releaseDueEntitlements(deps.db);

    return res.json({ ok: true, revoked, isWithinWindow, productId: entitlement.product_id });
  });

  // Envia e-mail de confirmação de compra ao usuário
  app.post('/api/members/confirm-purchase', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'n�o autenticado' });

    const { productId, orderId } = req.body;
    if (!productId || !orderId) {
      return res.status(400).json({ error: 'productId e orderId s�o obrigat�rios' });
    }

    // Busca a entitlement ativa do membro para esse produto
    const entitlement = deps.db
      .prepare(
        'SELECT id, status, release_at, granted_at, product_id FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1',
      )
      .get(member.id, productId) as { id: string; status: string; release_at: string | null; granted_at: string | null; product_id: string } | undefined;

    if (!entitlement) return res.status(404).json({ error: 'n�o encontrado acesso a este produto' });

    // Verifica se a compra est� paga
    const purchase = deps.db.prepare('SELECT id, status, buyer_email, buyer_name, total_cents, created_at FROM purchases WHERE order_id = ? AND status = ?').get(orderId, 'pago') as { id: string; status: string; buyer_email: string | null; buyer_name: string | null; total_cents: number; created_at: string } | undefined;

    if (!purchase) return res.status(404).json({ error: 'compra n�o encontrada ou n�o paga' });

    // TODO: Integrar com SMTP configurado via variaveis de ambiente
    // Por enquanto, registra o evento de confirmação no log e retorna status
    const confirmationDate = new Date().toLocaleString('pt-BR');
    const productName = entitlement.product_id; // TODO: buscar nome real do produto

    console.log('[Compra Confirmada]');
    console.log('  Membro:', member.id, member.email);
    console.log('  Produto:', productName);
    console.log('  Pedido:', orderId);
    console.log('  Compra:', purchase.buyer_email, purchase.buyer_name);
    console.log('  Total:', purchase.total_cents, 'cents');
    console.log('  Data:', confirmationDate);

    return res.json({
      ok: true,
      message: 'Compra registrada com sucesso',
      confirmationDate,
      productId: entitlement.product_id,
      purchaseId: purchase.id,
    });
  });

  // Bloqueia/desbloqueia e-mail de usuário na área administrativa
  app.post('/api/admin/members/block', (req, res) => {
    const admin = getSessionMember(deps.db, getSessionToken(req));
    if (!admin) return res.status(401).json({ error: 'n�o autenticado' });

    const { email, motivo } = req.body;
    if (!email) return res.status(400).json({ error: 'e-mail é obrigatório' });

    const now = new Date().toISOString();
    const bloqueado = '1';
    const data_bloqueio = now;

    // Atualiza a tabela de usuários
    const result = deps.db
      .prepare(
        'UPDATE members SET bloqueado = ?, motivo_bloqueio = ?, data_bloqueio = ? WHERE email = ?',
      )
      .run(bloqueado, motivo, data_bloqueio, email);

    const updated = result.changes > 0;

    if (!updated) return res.status(404).json({ error: 'usuário n�o encontrado' });

    // Se bloquear, também pode revogar acessos ativos
    if (bloqueado === '1' && motivo) {
      const entitlements = deps.db
        .prepare('SELECT id, product_id FROM entitlements WHERE member_id IN (SELECT id FROM members WHERE email = ?)')
        .all(email) as { id: string; product_id: string }[];

      for (const ent of entitlements) {
        deps.db.prepare('DELETE FROM entitlements WHERE id = ?').run(ent.id);
      }
    }

    return res.json({ ok: true, updated, bloqueado, motivo, data: data_bloqueio });
  });

  app.get('/api/members/library', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });
    const now = new Date();
    releaseDueEntitlements(deps.db, now);
    const entitlements = listMemberEntitlements(deps.db, member.id);
    const byProduct = new Map(entitlements.map((e) => [e.product_id, e]));
    const products = listAllRecords(deps.db)
      .filter((p) => byProduct.has(p.id))
      .map((p) => {
        const e = byProduct.get(p.id)!;
        return {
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
          acessoStatus: e.status,
          liberadoEm: e.released_at,
          liberaEm: e.release_at,
        };
      });
    return res.json({ member: memberPayload(member), products });
  });

  app.get('/api/members/content/:productId', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });

    const product = getRecordById(deps.db, req.params.productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    releaseDueEntitlements(deps.db);
    const entitlement = getMemberEntitlement(deps.db, member.id, product.id);
    if (!entitlement) return res.status(403).json({ error: 'você não tem acesso a este conteúdo' });
    if (entitlement.status !== 'liberado') {
      return res.status(403).json({
        error: entitlement.release_at
          ? `acesso programado para liberação em ${new Date(entitlement.release_at).toLocaleString('pt-BR')}`
          : 'acesso aguardando liberação pelo administrador',
      });
    }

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
        tipo: viewKindFor(file.nome),
        mime: mimeForView(file.nome),
        viewUrl: `/api/members/view/${product.id}/${index}`,
        downloadUrl: `/api/members/download/${product.id}/${index}`,
      })),
    });
  });

  app.get('/api/members/view/:productId/:index', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'n\u00e3o autenticado' });

    const product = getRecordById(deps.db, req.params.productId);
    if (!product) return res.status(404).json({ error: 'produto n\u00e3o encontrado' });

    releaseDueEntitlements(deps.db);
    const entitlement = getMemberEntitlement(deps.db, member.id, product.id);
    if (!entitlement || entitlement.status !== 'liberado') {
      return res.status(403).json({ error: 'sem acesso' });
    }

    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0) {
      return res.status(400).json({ error: 'arquivo inv\u00e1lido' });
    }

    const located = locateProductFile(deps, res, product, index);
    if (!located) return;

    const kind = viewKindFor(located.nome);
    if (isStreamable(kind)) {
      const safeName = located.nome.replace(/["\\\r\n]/g, '_');
      res.setHeader('Content-Type', mimeForView(located.nome));
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(located.nome)}`,
      );
      res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
      return res.sendFile(located.full);
    }

    if (kind === 'unsupported') {
      return sendProductFile(deps, res, product, index);
    }

    renderDocument(located.full, located.nome)
      .then((rendered) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
        res.send(documentPage(located.nome, rendered.html ?? ''));
      })
      .catch(() => {
        res
          .status(422)
          .json({ error: 'n\u00e3o foi poss\u00edvel abrir este documento para visualiza\u00e7\u00e3o' });
      });
  });

  app.get('/api/members/download/:productId', (req, res) => {
    const member = getSessionMember(deps.db, getSessionToken(req));
    if (!member) return res.status(401).json({ error: 'não autenticado' });

    const product = getRecordById(deps.db, req.params.productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    releaseDueEntitlements(deps.db);
    const entitlement = getMemberEntitlement(deps.db, member.id, product.id);
    if (!entitlement || entitlement.status !== 'liberado') return res.status(403).json({ error: 'sem acesso' });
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

    releaseDueEntitlements(deps.db);
    const entitlement = getMemberEntitlement(deps.db, member.id, product.id);
    if (!entitlement || entitlement.status !== 'liberado') return res.status(403).json({ error: 'sem acesso' });

    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0) {
      return res.status(400).json({ error: 'arquivo inválido' });
    }

    return sendProductFile(deps, res, product, index);
  });
}

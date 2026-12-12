import express, { type Express, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { AppConfig } from '../config';
import { InvalidFilePathError, resolvePrivatePath } from '../files';
import { buildPreviewView, selectPreviewFile, verifyPreviewToken } from '../preview';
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
import { withTransaction } from '../db';
import {
  grantManualEntitlement,
  listMemberEntitlements,
  listMembersWithStats,
  normalizeEmail,
  releaseEntitlementNow,
  revokeEntitlement,
  upsertMemberFromPurchase,
} from '../members';
import {
  PublishValidationError,
  ProductInUseError,
  ProductNotFoundError,
  SlugTakenError,
  archiveProductRecord,
  createProductRecord,
  deleteProductRecord,
  getRecordById,
  listAllRecords,
  productInputSchema,
  publishProductRecord,
  unpublishProductRecord,
  updateProductRecord,
} from '../products';
import {
  buildPublicTracking,
  getTrackingSettings,
  saveTrackingSettings,
  trackingInputSchema,
} from '../tracking';
import { trackingForMember } from '../purchaseTracking';
import {
  getSiteSettings,
  saveSiteSettings,
  siteSettingsInputSchema,
} from '../siteSettings';
import {
  emailSettingsInputSchema,
  getEmailSettingsView,
  saveEmailSettings,
} from '../emailSettings';
import {
  getPaymentProvidersSettings,
  publicPaymentProvidersSettings,
  savePaymentProvidersSettings,
  type PaymentProviderId,
} from '../paymentProviders';

interface AdminDeps {
  db: DatabaseSync;
  config: AppConfig;
}

const loginSchema = z.object({
  password: z.string().min(1).max(200),
});

const createProductSchema = productInputSchema.extend({
  publicar: z.boolean().optional(),
});

const grantSchema = z
  .object({
    email: z.string().trim().email().optional(),
    memberId: z.string().min(1).optional(),
    productId: z.string().min(1),
    releaseNow: z.boolean().optional(),
    releaseInDays: z.number().int().min(0).max(365).optional(),
  })
  .refine((value) => Boolean(value.email || value.memberId), {
    message: 'informe o e-mail ou o membro',
  });

const revokeSchema = z.object({
  memberId: z.string().min(1),
  productId: z.string().min(1),
});

const releaseSchema = z.object({
  memberId: z.string().min(1),
  productId: z.string().min(1),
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

  const mutationGuard = requireAdminMutation(config);
  router.use((req: Request, res: Response, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next();
    }
    return mutationGuard(req, res, next);
  });

  router.get('/products', (_req: Request, res: Response) => {
    res.json(listAllRecords(db));
  });

  router.get('/payment-providers', (_req: Request, res: Response) => {
    const settings = getPaymentProvidersSettings(db, config);
    return res.json(publicPaymentProvidersSettings(settings));
  });

  router.put('/payment-providers', (req: Request, res: Response) => {
    const schema = z.object({
      checkoutRefParam: z.string().trim().min(1).max(40).default('ref'),
      providers: z.array(
        z.object({
          id: z.enum(['kiwify', 'hotmart', 'testenovoprovedor']),
          nome: z.string().trim().min(1).max(60),
          ativo: z.boolean(),
          secret: z.string().trim().max(500).optional().default(''),
        }),
      ).min(1),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    const existing = getPaymentProvidersSettings(db, config);
    const saved = savePaymentProvidersSettings(db, {
      checkoutRefParam: parsed.data.checkoutRefParam,
      providers: parsed.data.providers.map((p) => ({
        id: p.id as PaymentProviderId,
        nome: p.nome,
        ativo: p.ativo,
        secret: p.secret ?? '',
      })),
    }, existing);
    return res.json(publicPaymentProvidersSettings(saved));
  });
  router.get('/tracking', (_req: Request, res: Response) => {
    res.json(getTrackingSettings(db));
  });

  router.put('/tracking', (req: Request, res: Response) => {
    const parsed = trackingInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    return res.json(saveTrackingSettings(db, parsed.data));
  });

  router.get('/site-settings', (_req: Request, res: Response) => {
    res.json(getSiteSettings(db));
  });

  router.put('/site-settings', (req: Request, res: Response) => {
    const parsed = siteSettingsInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    return res.json(saveSiteSettings(db, parsed.data));
  });

  router.get('/email-settings', (_req: Request, res: Response) => {
    res.json(getEmailSettingsView(db, config));
  });

  router.put('/email-settings', (req: Request, res: Response) => {
    const parsed = emailSettingsInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    return res.json(saveEmailSettings(db, config, parsed.data));
  });

  router.get('/products/:id', (req: Request, res: Response) => {
    const record = getRecordById(db, String(req.params.id));
    if (!record) return res.status(404).json({ error: 'produto não encontrado' });
    return res.json(record);
  });

  router.get('/products/:id/preview', (req: Request, res: Response) => {
    const record = getRecordById(db, String(req.params.id));
    if (!record) return res.status(404).json({ error: 'produto não encontrado' });
    return res.json(
      buildPreviewView(record, {
        secret: config.previewSecret,
        urlPrefix: '/api/admin/products',
      }),
    );
  });

  router.get('/products/:id/preview.pdf', (req: Request, res: Response) => {
    const record = getRecordById(db, String(req.params.id));
    if (!record) return res.status(404).json({ error: 'produto não encontrado' });
    if (!verifyPreviewToken(record.id, String(req.query.t ?? ''), config.previewSecret)) {
      return res.status(403).json({ error: 'prévia expirada; recarregue a página' });
    }

    const file = selectPreviewFile(record);
    if (!file) return res.status(404).json({ error: 'prévia indisponível' });

    let absolute: string;
    try {
      absolute = resolvePrivatePath(file, { uploadDir: config.uploadDir });
    } catch (error) {
      if (error instanceof InvalidFilePathError) {
        return res.status(400).json({ error: 'caminho inválido' });
      }
      throw error;
    }
    if (!existsSync(absolute)) return res.status(404).json({ error: 'arquivo não encontrado' });

    return res.sendFile(absolute, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'Cache-Control': 'no-store',
      },
    });
  });

  router.post('/products', (req: Request, res: Response) => {
    const parsed = createProductSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }

    const { publicar, ...input } = parsed.data;
    try {
      const record = withTransaction(db, () => {
        const draft = createProductRecord(db, input);
        return publicar ? publishProductRecord(db, draft.id) : draft;
      });
      return res.status(201).json(record);
    } catch (error) {
      return sendDomainError(res, error);
    }
  });

  router.put('/products/:id', (req: Request, res: Response) => {
    const parsed = productInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    try {
      return res.json(updateProductRecord(db, String(req.params.id), parsed.data));
    } catch (error) {
      return sendDomainError(res, error);
    }
  });

  router.post('/products/:id/publicar', (req: Request, res: Response) => {
    try {
      return res.json(publishProductRecord(db, String(req.params.id)));
    } catch (error) {
      return sendDomainError(res, error);
    }
  });

  router.post('/products/:id/despublicar', (req: Request, res: Response) => {
    try {
      return res.json(unpublishProductRecord(db, String(req.params.id)));
    } catch (error) {
      return sendDomainError(res, error);
    }
  });

  router.post('/products/:id/arquivar', (req: Request, res: Response) => {
    try {
      return res.json(archiveProductRecord(db, String(req.params.id)));
    } catch (error) {
      return sendDomainError(res, error);
    }
  });

  router.delete('/products/:id', (req: Request, res: Response) => {
    try {
      deleteProductRecord(db, String(req.params.id));
      return res.status(204).end();
    } catch (error) {
      return sendDomainError(res, error);
    }
  });

  router.get('/overview', (_req: Request, res: Response) => {
    const members = listMembersWithStats(db).map((member) => ({
      id: member.id,
      email: member.email,
      name: member.name,
      createdAt: member.created_at,
      updatedAt: member.updated_at,
      entitlementsCount: Number(member.entitlements_count ?? 0),
    }));

    const orders = (
      db
        .prepare(
          `SELECT o.id, o.status, o.buyer_name, o.buyer_email, o.total_cents, o.created_at, o.updated_at,
                  (SELECT COUNT(*) FROM purchases p WHERE p.order_id = o.id) AS purchases_count,
                  (SELECT COUNT(*) FROM purchases p WHERE p.order_id = o.id AND p.status = 'pago') AS paid_count
             FROM orders o
            ORDER BY o.created_at DESC
            LIMIT 200`,
        )
        .all() as Array<{
        id: string;
        status: string;
        buyer_name: string | null;
        buyer_email: string | null;
        total_cents: number;
        created_at: string;
        updated_at: string;
        purchases_count: number;
        paid_count: number;
      }>
    ).map((order) => ({
      id: order.id,
      status: order.status,
      buyerName: order.buyer_name,
      buyerEmail: order.buyer_email,
      totalCents: order.total_cents,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      purchasesCount: Number(order.purchases_count ?? 0),
      paidCount: Number(order.paid_count ?? 0),
    }));

    const products = listAllRecords(db).map((product) => ({
      id: product.id,
      nome: product.nome,
      tipo: product.tipo,
      status: product.status,
      precoCentavos: product.precoCentavos,
    }));

    return res.json({ members, orders, products });
  });

  router.get('/members/:id/entitlements', (req: Request, res: Response) => {
    const memberId = String(req.params.id);
    const entitlements = listMemberEntitlements(db, memberId).map((entitlement) => ({
      ...entitlement,
      productName: getRecordById(db, entitlement.product_id)?.nome ?? entitlement.product_id,
    }));
    return res.json({ entitlements });
  });

  router.get('/members/:id/tracking', (req: Request, res: Response) => {
    const { tracking, history } = trackingForMember(db, String(req.params.id));
    const publicSettings = buildPublicTracking(getTrackingSettings(db));
    return res.json({
      tracking,
      history,
      configured: {
        meta: Boolean(publicSettings.metaPixelId),
        ga4: Boolean(publicSettings.ga4Id),
        ads: Boolean(publicSettings.googleAds?.id && publicSettings.googleAds?.rotulo),
      },
    });
  });

  router.post('/entitlements/grant', (req: Request, res: Response) => {
    const parsed = grantSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }

    const product = getRecordById(db, parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    let memberId = parsed.data.memberId ?? null;
    if (!memberId && parsed.data.email) {
      memberId = upsertMemberFromPurchase(db, {
        email: normalizeEmail(parsed.data.email),
        name: null,
      }).id;
    }
    if (!memberId) return res.status(400).json({ error: 'membro inválido' });

    const now = new Date();
    const releaseNow = parsed.data.releaseNow ?? true;
    const releaseAt = !releaseNow
      ? new Date(now.getTime() + (parsed.data.releaseInDays ?? 7) * 24 * 60 * 60 * 1000).toISOString()
      : now.toISOString();

    const result = grantManualEntitlement(db, {
      memberId,
      productId: product.id,
      releaseNow,
      releaseAt,
      now,
    });
    return res.status(201).json({ ok: true, ...result, memberId, productId: product.id });
  });

  router.post('/entitlements/release', (req: Request, res: Response) => {
    const parsed = releaseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    const released = releaseEntitlementNow(db, parsed.data.memberId, parsed.data.productId);
    return res.json({ ok: true, released });
  });

  router.post('/entitlements/revoke', (req: Request, res: Response) => {
    const parsed = revokeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'dados inválidos', issues: parsed.error.issues });
    }
    const revoked = revokeEntitlement(db, parsed.data.memberId, parsed.data.productId);
    return res.json({ ok: true, revoked });
  });

  app.use('/api/admin', router);
}

function sendDomainError(res: Response, error: unknown): Response {
  if (error instanceof SlugTakenError) {
    return res.status(409).json({ error: error.message });
  }
  if (error instanceof ProductNotFoundError) {
    return res.status(404).json({ error: error.message });
  }
  if (error instanceof ProductInUseError) {
    return res.status(409).json({ error: error.message });
  }
  if (error instanceof PublishValidationError) {
    return res.status(422).json({ error: error.message, issues: error.issues });
  }
  throw error;
}




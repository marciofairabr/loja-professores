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
  getTrackingSettings,
  saveTrackingSettings,
  trackingInputSchema,
} from '../tracking';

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

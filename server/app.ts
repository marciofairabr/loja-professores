import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from './config';
import { createOrder, getOrderView } from './orders';
import { registerDemoRoutes } from './demo';
import { registerAdminRoutes } from './routes/admin';
import { registerMemberRoutes } from './routes/members';
import { registerProductRoutes } from './routes/products';
import { registerTrackingRoutes } from './routes/tracking';
import { registerUploadRoutes } from './uploads';
import { registerWebhookRoutes } from './routes/webhooks';

export interface AppDeps {
  db: DatabaseSync;
  config: AppConfig;
}

export function createApp({ db, config }: AppDeps): Express {
  const app = express();

  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use('/api/webhooks', express.raw({ type: '*/*' }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: config.paymentMode });
  });

  app.post('/api/orders', (req, res) => {
    const productIds = req.body?.productIds;
    if (!Array.isArray(productIds)) {
      return res.status(400).json({ error: 'productIds é obrigatório' });
    }
    try {
      const order = createOrder(db, { productIds });
      return res.status(201).json(order);
    } catch {
      return res.status(400).json({ error: 'pedido inválido' });
    }
  });

  app.get('/api/orders/:id', (req, res) => {
    const order = getOrderView(db, req.params.id);
    if (!order) return res.status(404).json({ error: 'pedido não encontrado' });
    return res.json(order);
  });

  registerWebhookRoutes(app, { db, config });
  registerDemoRoutes(app, { db, config });
  registerProductRoutes(app, { db, config });
  registerTrackingRoutes(app, { db });
  registerUploadRoutes(app, { db, config });
  registerAdminRoutes(app, { db, config });
  registerMemberRoutes(app, { db, config });

  for (const kind of ['capas', 'galeria'] as const) {
    app.use(
      `/uploads/${kind}`,
      express.static(join(config.uploadDir, kind), {
        setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
      }),
    );
  }

  const dist = join(fileURLToPath(new URL('..', import.meta.url)), 'dist');
  if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(join(dist, 'index.html'));
      }
      return next();
    });
  }

  return app;
}

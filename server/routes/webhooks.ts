import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from '../config';
import { processEvent } from '../webhooks/process';
import { normalizeKiwify, verifyKiwifySignature } from '../webhooks/kiwify';
import { normalizeHotmart, verifyHotmartHottok } from '../webhooks/hotmart';

interface WebhookDeps {
  db: DatabaseSync;
  config: AppConfig;
}

export function registerWebhookRoutes(app: Express, deps: WebhookDeps): void {
  app.post('/api/webhooks/kiwify', (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const signature = typeof req.query.signature === 'string' ? req.query.signature : undefined;

    if (!verifyKiwifySignature(raw, signature, deps.config.kiwifyWebhookSecret)) {
      return res.status(401).json({ error: 'assinatura inválida' });
    }

    let event;
    try {
      event = normalizeKiwify(raw);
    } catch {
      return res.status(400).json({ error: 'payload inválido' });
    }

    if (!event) return res.status(200).json({ ok: true, ignored: true });

    const result = processEvent(deps.db, event);
    return res.status(result.matched ? 200 : 202).json(result);
  });

  app.post('/api/webhooks/hotmart', (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const hottok = req.header('x-hotmart-hottok');

    if (!verifyHotmartHottok(hottok, deps.config.hotmartHottok)) {
      return res.status(401).json({ error: 'assinatura inválida' });
    }

    let event;
    try {
      event = normalizeHotmart(raw);
    } catch {
      return res.status(400).json({ error: 'payload inválido' });
    }

    if (!event) return res.status(200).json({ ok: true, ignored: true });

    const result = processEvent(deps.db, event);
    return res.status(result.matched ? 200 : 202).json(result);
  });
}

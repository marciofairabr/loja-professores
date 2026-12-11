import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from '../config';
import type { NormalizedEvent } from '../webhooks/normalized';
import { processEvent } from '../webhooks/process';
import { normalizeKiwify, verifyKiwifySignature } from '../webhooks/kiwify';
import { normalizeHotmart, verifyHotmartHottok } from '../webhooks/hotmart';
import { normalizeTestProvider, verifyTestProviderToken } from '../webhooks/testenovoprovedor';
import { cancelAccessForWebhook } from '../webhooks/cancel-access';
import { getProviderSecret } from '../paymentProviders';

interface WebhookDeps {
  db: DatabaseSync;
  config: AppConfig;
}

export function registerWebhookRoutes(app: Express, deps: WebhookDeps): void {
  app.post('/api/webhooks/kiwify', (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const signature = typeof req.query.signature === 'string' ? req.query.signature : undefined;
    const secret = getProviderSecret(deps.db, deps.config, 'kiwify');

    if (!verifyKiwifySignature(raw, signature, secret)) {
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
    const secret = getProviderSecret(deps.db, deps.config, 'hotmart');

    if (!verifyHotmartHottok(hottok, secret)) {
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

  app.post('/api/webhooks/testenovoprovedor', (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const token = req.header('x-provider-token') ?? (typeof req.query.token === 'string' ? req.query.token : undefined);
    const secret = getProviderSecret(deps.db, deps.config, 'testenovoprovedor');

    if (!verifyTestProviderToken(token, secret)) {
      return res.status(401).json({ error: 'assinatura inválida' });
    }

    let event;
    try {
      event = normalizeTestProvider(raw);
    } catch {
      return res.status(400).json({ error: 'payload inválido' });
    }

    if (!event) return res.status(200).json({ ok: true, ignored: true });

    const result = processEvent(deps.db, event);
    return res.status(result.matched ? 200 : 202).json(result);
  });

  app.post('/api/webhooks/cancel-access', (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

    let event;
    try {
      event = {
        provider: 'testenovoprovedor' as const,
        status: 'recusado',
        externalId: String(req.body.event_id),
        buyerEmail: String(req.body.buyer_email),
        productId: String(req.body.product_id),
        buyerName: String(req.body.buyer_name ?? undefined),
        amountCents: Number(req.body.amount_cents ?? undefined),
        reference: req.body.reference
          ? { orderId: String(req.body.reference.orderId), purchaseId: String(req.body.reference.purchaseId) }
          : undefined,
      } as NormalizedEvent;
    } catch {
      return res.status(400).json({ error: 'payload inválido' });
    }

    if (!event.buyerEmail || !event.productId) {
      return res.status(400).json({ error: 'buyerEmail e productId são obrigatórios' });
    }

    const result = cancelAccessForWebhook(deps.db, event);
    return res.status(200).json(result);
  });
}

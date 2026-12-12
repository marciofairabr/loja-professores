import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  FUNNEL_EVENT_NAMES,
  markConversionSent,
  recordFunnelForOrder,
  recordSessionFunnel,
  type ConsentSnapshotInput,
} from '../purchaseTracking';
import { buildPublicTracking, getTrackingSettings } from '../tracking';
import { getSiteSettings } from '../siteSettings';

interface TrackingDeps {
  db: DatabaseSync;
}

const consentSchema = z.object({
  decided: z.boolean(),
  analise: z.boolean().nullable(),
  marketing: z.boolean().nullable(),
});

const funnelEventSchema = z.object({
  event: z.enum(FUNNEL_EVENT_NAMES),
  at: z.string().min(1),
});

const funnelSchema = z
  .object({
    orderId: z.string().min(1).optional(),
    sessionId: z.string().min(1).max(100).optional(),
    events: z.array(funnelEventSchema).max(50),
    consent: consentSchema,
  })
  .refine((value) => Boolean(value.orderId || value.sessionId), {
    message: 'orderId ou sessionId é obrigatório',
  });

const conversionSentSchema = z.object({
  orderId: z.string().min(1),
  platform: z.enum(['meta', 'ga4', 'ads']),
  consent: consentSchema,
});

function coerceConsent(consent: ConsentSnapshotInput): ConsentSnapshotInput {
  if (consent.decided) return consent;
  return { decided: false, analise: null, marketing: null };
}

export function registerTrackingRoutes(app: Express, { db }: TrackingDeps): void {
  app.get('/api/tracking', (_req, res) => {
    res.json(buildPublicTracking(getTrackingSettings(db)));
  });

  app.get('/api/site-settings', (_req, res) => {
    res.json(getSiteSettings(db));
  });

  app.post('/api/tracking/funnel', (req, res) => {
    const parsed = funnelSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'dados inválidos' });
    const consent = coerceConsent(parsed.data.consent);
    if (parsed.data.orderId) {
      recordFunnelForOrder(db, {
        orderId: parsed.data.orderId,
        events: parsed.data.events,
        consent,
        sessionId: parsed.data.sessionId ?? null,
      });
    } else if (parsed.data.sessionId) {
      recordSessionFunnel(db, {
        sessionId: parsed.data.sessionId,
        events: parsed.data.events,
        consent,
      });
    }
    return res.status(204).end();
  });

  app.post('/api/tracking/conversion-sent', (req, res) => {
    const parsed = conversionSentSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'dados inválidos' });
    const changed = markConversionSent(db, {
      orderId: parsed.data.orderId,
      platform: parsed.data.platform,
      consent: coerceConsent(parsed.data.consent),
    });
    return res.json({ ok: true, changed });
  });
}

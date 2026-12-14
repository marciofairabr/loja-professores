import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { PublicTrackingSettings, TrackingSettings } from '../shared/types';

const TRACKING_META_KEY = 'tracking_settings';

const META_PIXEL_PATTERN = /^\d{5,20}$/;
const GOOGLE_ADS_PATTERN = /^AW-\d{6,20}$/;
const GOOGLE_ADS_LABEL_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const GA4_PATTERN = /^G-[A-Z0-9]{4,20}$/;

function optionalPattern(pattern: RegExp, message: string, max: number) {
  return z
    .string()
    .trim()
    .max(max, message)
    .refine((value) => (value === '' || pattern.test?.(value)) ?? false, { message });
}

const trackingShape = z.object({
  metaPixelId: optionalPattern(
    META_PIXEL_PATTERN,
    'Use apenas o ID numérico do pixel da Meta (5 a 20 dígitos).',
    20,
  ),
  metaAtivo: z.boolean(),
  googleAdsId: optionalPattern(
    GOOGLE_ADS_PATTERN,
    'Use o ID da tag do Google Ads no formato AW-123456789.',
    32,
  ),
  googleAdsRotulo: optionalPattern(
    GOOGLE_ADS_LABEL_PATTERN,
    'O rótulo de conversão aceita letras, números, hífen e sublinhado.',
    64,
  ),
  googleAdsAtivo: z.boolean(),
  ga4Id: optionalPattern(
    GA4_PATTERN,
    'Use o ID de medição do GA4 no formato G-XXXXXXXX.',
    24,
  ),
  ga4Ativo: z.boolean(),
  clarityProjectId: z
    .string()
    .trim()
    .max(32, 'Use no máximo 32 caracteres para o ID do projeto do Clarity.')
    .refine((value) => value === '' || /^[a-zA-Z0-9]+$/.test(value), {
      message: 'O ID do projeto do Clarity deve conter apenas letras e números.',
    }),
});

function requireIdsWhenEnabled(
  value: z.infer<typeof trackingShape>,
  ctx: z.RefinementCtx,
): void {
  if (value.metaAtivo && !value.metaPixelId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['metaPixelId'],
      message: 'Informe o ID do pixel antes de ativar a Meta.',
    });
  }
  if (value.googleAdsAtivo && !value.googleAdsId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['googleAdsId'],
      message: 'Informe o ID da tag antes de ativar o Google Ads.',
    });
  }
  if (value.ga4Ativo && !value.ga4Id) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ga4Id'],
      message: 'Informe o ID de medição antes de ativar o GA4.',
    });
  }
}

export const trackingInputSchema = trackingShape.superRefine(requireIdsWhenEnabled);

const trackingStoreSchema = trackingShape.extend({
  atualizadoEm: z.string().nullable(),
});

export const DEFAULT_TRACKING_SETTINGS: TrackingSettings = {
  metaPixelId: '',
  metaAtivo: false,
  googleAdsId: '',
  googleAdsRotulo: '',
  googleAdsAtivo: false,
  ga4Id: '',
  ga4Ativo: false,
  clarityProjectId: '',
  atualizadoEm: null,
};

export function getTrackingSettings(db: DatabaseSync): TrackingSettings {
  const row = db.prepare('SELECT valor FROM meta WHERE chave = ?').get(TRACKING_META_KEY) as
    | { valor: string }
    | undefined;
  if (!row) return { ...DEFAULT_TRACKING_SETTINGS };

  try {
    const parsed = trackingStoreSchema.safeParse(JSON.parse(row.valor));
    return parsed.success ? parsed.data : { ...DEFAULT_TRACKING_SETTINGS };
  } catch {
    return { ...DEFAULT_TRACKING_SETTINGS };
  }
}

export function saveTrackingSettings(
  db: DatabaseSync,
  input: z.infer<typeof trackingInputSchema>,
): TrackingSettings {
  const stored: TrackingSettings = {
    ...input,
    atualizadoEm: new Date().toISOString(),
  };
  db.prepare('INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)').run(
    TRACKING_META_KEY,
    JSON.stringify(stored),
  );
  return stored;
}

export function buildPublicTracking(settings: TrackingSettings): PublicTrackingSettings {
  return {
    metaPixelId: settings.metaAtivo && settings.metaPixelId ? settings.metaPixelId : null,
    googleAds:
      settings.googleAdsAtivo && settings.googleAdsId
        ? { id: settings.googleAdsId, rotulo: settings.googleAdsRotulo }
        : null,
    ga4Id: settings.ga4Ativo && settings.ga4Id ? settings.ga4Id : null,
    clarityProjectId: settings.clarityProjectId ? settings.clarityProjectId : null,
  };
}

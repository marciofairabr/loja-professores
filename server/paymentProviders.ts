import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

const PROVIDER_KEY = 'payment_providers_settings';

export const paymentProviderIdSchema = z.enum(['kiwify', 'hotmart', 'testenovoprovedor']);
export type PaymentProviderId = z.infer<typeof paymentProviderIdSchema>;

const providerSchema = z.object({
  id: paymentProviderIdSchema,
  nome: z.string().trim().min(1).max(60),
  ativo: z.boolean(),
  secret: z.string().trim().max(500),
});

const settingsSchema = z.object({
  checkoutRefParam: z.string().trim().min(1).max(40).default('ref'),
  providers: z.tuple([
    providerSchema.extend({ id: z.literal('kiwify') }),
    providerSchema.extend({ id: z.literal('hotmart') }),
    providerSchema.extend({ id: z.literal('testenovoprovedor') }),
  ]),
  atualizadoEm: z.string().nullable(),
});

export type PaymentProviderSetting = z.infer<typeof providerSchema>;
export type PaymentProvidersSettings = z.infer<typeof settingsSchema>;

export interface PaymentProvidersInput {
  checkoutRefParam: string;
  providers: Array<{
    id: PaymentProviderId;
    nome: string;
    ativo: boolean;
    secret: string;
  }>;
}

export function defaultPaymentProvidersSettings(env: {
  kiwifyWebhookSecret?: string;
  hotmartHottok?: string;
  checkoutRefParam?: string;
  paymentMode?: string;
}): PaymentProvidersSettings {
  return {
    checkoutRefParam: env.checkoutRefParam?.trim() || 'ref',
    providers: [
      { id: 'kiwify', nome: 'Kiwify', ativo: true, secret: env.kiwifyWebhookSecret ?? '' },
      { id: 'hotmart', nome: 'Hotmart', ativo: true, secret: env.hotmartHottok ?? '' },
      {
        id: 'testenovoprovedor',
        nome: 'Teste Novo Provedor',
        ativo: env.paymentMode !== 'live',
        secret: '',
      },
    ],
    atualizadoEm: null,
  };
}

export function getPaymentProvidersSettings(
  db: DatabaseSync,
  env: { kiwifyWebhookSecret?: string; hotmartHottok?: string; checkoutRefParam?: string; paymentMode?: string },
): PaymentProvidersSettings {
  const defaults = defaultPaymentProvidersSettings(env);
  const row = db.prepare('SELECT valor FROM meta WHERE chave = ?').get(PROVIDER_KEY) as
    | { valor: string }
    | undefined;
  if (!row) return defaults;
  try {
    const parsed = settingsSchema.safeParse(JSON.parse(row.valor));
    if (!parsed.success) return defaults;
    // Ensure all providers exist in fixed order.
    const byId = new Map(parsed.data.providers.map((p) => [p.id, p]));
    return {
      checkoutRefParam: parsed.data.checkoutRefParam || defaults.checkoutRefParam,
      providers: defaults.providers.map((d) => ({ ...d, ...(byId.get(d.id) ?? {}) })) as PaymentProvidersSettings['providers'],
      atualizadoEm: parsed.data.atualizadoEm,
    };
  } catch {
    return defaults;
  }
}

export function savePaymentProvidersSettings(
  db: DatabaseSync,
  input: PaymentProvidersInput,
  existing?: PaymentProvidersSettings,
): PaymentProvidersSettings {
  const current = existing;
  const pick = (id: PaymentProviderId, fallbackName: string) => {
    const raw = input.providers.find((p) => p.id === id);
    const prev = current?.providers.find((p) => p.id === id);
    const secretInput = raw?.secret?.trim() ?? '';
    return {
      id,
      nome: raw?.nome?.trim() || fallbackName,
      ativo: Boolean(raw?.ativo),
      // empty string means "keep existing secret" when one exists
      secret: secretInput || prev?.secret || '',
    };
  };
  const normalized: PaymentProvidersSettings = {
    checkoutRefParam: input.checkoutRefParam.trim() || 'ref',
    providers: [
      pick('kiwify', 'Kiwify'),
      pick('hotmart', 'Hotmart'),
      pick('testenovoprovedor', 'Teste Novo Provedor'),
    ] as PaymentProvidersSettings['providers'],
    atualizadoEm: new Date().toISOString(),
  };
  const parsed = settingsSchema.parse(normalized);
  db.prepare('INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)').run(
    PROVIDER_KEY,
    JSON.stringify(parsed),
  );
  return parsed;
}

export function getProviderSecret(
  db: DatabaseSync,
  env: { kiwifyWebhookSecret?: string; hotmartHottok?: string; checkoutRefParam?: string; paymentMode?: string },
  id: PaymentProviderId,
): string {
  const settings = getPaymentProvidersSettings(db, env);
  const provider = settings.providers.find((p) => p.id === id);
  const fromDb = provider?.secret?.trim() ?? '';
  if (fromDb) return fromDb;
  if (id === 'kiwify') return env.kiwifyWebhookSecret ?? '';
  if (id === 'hotmart') return env.hotmartHottok ?? '';
  return '';
}

export function publicPaymentProvidersSettings(settings: PaymentProvidersSettings) {
  return {
    checkoutRefParam: settings.checkoutRefParam,
    atualizadoEm: settings.atualizadoEm,
    providers: settings.providers.map((p) => ({
      id: p.id,
      nome: p.nome,
      ativo: p.ativo,
      hasSecret: Boolean(p.secret.trim()),
      secretMasked: p.secret ? `${'*'.repeat(Math.min(8, p.secret.length))}` : '',
    })),
  };
}


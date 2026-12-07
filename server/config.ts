export type PaymentMode = 'demo' | 'live';

export interface AppConfig {
  port: number;
  paymentMode: PaymentMode;
  corsOrigin: string;
  databasePath: string;
  demoSecret: string;
  kiwifyWebhookSecret: string;
  hotmartHottok: string;
  checkoutRefParam: string;
  adminPassword: string;
  adminSessionHours: number;
  previewSecret: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const paymentMode: PaymentMode = env.PAYMENT_MODE === 'live' ? 'live' : 'demo';

  const config: AppConfig = {
    port: Number(env.PORT ?? 3001),
    paymentMode,
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    databasePath: env.DATABASE_PATH ?? './server/data/loja.db',
    demoSecret: env.DEMO_SECRET ?? 'segredo-demo',
    kiwifyWebhookSecret: env.KIWIFY_WEBHOOK_SECRET ?? '',
    hotmartHottok: env.HOTMART_HOTTOK ?? '',
    checkoutRefParam: env.CHECKOUT_REF_PARAM ?? 'ref',
    adminPassword: env.ADMIN_PASSWORD ?? (paymentMode === 'live' ? '' : 'demo-admin'),
    adminSessionHours: Number(env.ADMIN_SESSION_HOURS ?? 12),
    previewSecret: env.PREVIEW_SECRET ?? env.DEMO_SECRET ?? 'segredo-demo',
  };

  if (paymentMode === 'live' && (!config.kiwifyWebhookSecret || !config.hotmartHottok)) {
    throw new Error('PAYMENT_MODE=live exige KIWIFY_WEBHOOK_SECRET e HOTMART_HOTTOK configurados');
  }

  if (paymentMode === 'live' && config.adminPassword.length < 12) {
    throw new Error('PAYMENT_MODE=live exige ADMIN_PASSWORD com pelo menos 12 caracteres');
  }

  return config;
}

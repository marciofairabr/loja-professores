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
  uploadDir: string;
  maxImageMb: number;
  maxPdfMb: number;
  maxMediaMb: number;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpFrom: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const paymentMode: PaymentMode = env.PAYMENT_MODE === 'live' ? 'live' : 'demo';

  const config: AppConfig = {
    port: Number(env.PORT ?? 3001),
    paymentMode,
    corsOrigin: env.CORS_ORIGIN ?? 'https://localhost:5173',
    databasePath: env.DATABASE_PATH ?? './server/data/loja.db',
    demoSecret: env.DEMO_SECRET ?? 'segredo-demo',
    kiwifyWebhookSecret: env.KIWIFY_WEBHOOK_SECRET ?? '',
    hotmartHottok: env.HOTMART_HOTTOK ?? '',
    checkoutRefParam: env.CHECKOUT_REF_PARAM ?? 'ref',
    adminPassword: env.ADMIN_PASSWORD ?? (paymentMode === 'live' ? '' : 'demo-admin'),
    adminSessionHours: Number(env.ADMIN_SESSION_HOURS ?? 12),
    previewSecret: env.PREVIEW_SECRET ?? env.DEMO_SECRET ?? 'segredo-demo',
    uploadDir: env.UPLOAD_DIR ?? './server/data/uploads',
    maxImageMb: Number(env.MAX_IMAGE_MB ?? 5),
    maxPdfMb: Number(env.MAX_PDF_MB ?? 60),
    maxMediaMb: Number(env.MAX_MEDIA_MB ?? 300),
    smtpHost: env.SMTP_HOST ?? '',
    smtpPort: Number(env.SMTP_PORT ?? 587),
    smtpUser: env.SMTP_USER ?? '',
    smtpPassword: env.SMTP_PASSWORD ?? '',
    smtpFrom: env.SMTP_FROM ?? 'no-reply@loja-professores.com',
  };

  if (paymentMode === 'live' && config.adminPassword.length < 12) {
    throw new Error('PAYMENT_MODE=live exige ADMIN_PASSWORD com pelo menos 12 caracteres');
  }

  return config;
}


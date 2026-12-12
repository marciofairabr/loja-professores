import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { AppConfig } from './config';

const EMAIL_SETTINGS_META_KEY = 'email_settings';

export const emailSettingsInputSchema = z.object({
  smtpHost: z.string().trim().max(255),
  smtpPort: z.number().int().min(1).max(65535),
  smtpUser: z.string().trim().max(255),
  // Senha em branco no salvamento significa manter a atual (nunca devolvida ao cliente).
  smtpPassword: z.string().max(500),
  smtpFrom: z.string().trim().max(255),
});

export interface StoredEmailSettings {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpFrom: string;
}

export interface EmailSettingsView {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  hasPassword: boolean;
}

function getStoredEmailSettings(db: DatabaseSync): StoredEmailSettings | null {
  const row = db.prepare('SELECT valor FROM meta WHERE chave = ?').get(EMAIL_SETTINGS_META_KEY) as
    | { valor: string }
    | undefined;
  if (!row) return null;

  try {
    const parsed = emailSettingsInputSchema.safeParse(JSON.parse(row.valor));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function toView(settings: StoredEmailSettings): EmailSettingsView {
  return {
    smtpHost: settings.smtpHost,
    smtpPort: settings.smtpPort,
    smtpUser: settings.smtpUser,
    smtpFrom: settings.smtpFrom,
    hasPassword: settings.smtpPassword.length > 0,
  };
}

export function getEmailSettingsView(db: DatabaseSync, config: AppConfig): EmailSettingsView {
  const stored = getStoredEmailSettings(db);
  if (stored) return toView(stored);

  return toView({
    smtpHost: config.smtpHost,
    smtpPort: config.smtpPort,
    smtpUser: config.smtpUser,
    smtpPassword: config.smtpPassword,
    smtpFrom: config.smtpFrom,
  });
}

export function saveEmailSettings(
  db: DatabaseSync,
  config: AppConfig,
  input: z.infer<typeof emailSettingsInputSchema>,
): EmailSettingsView {
  const existing = getStoredEmailSettings(db);
  const currentPassword = existing?.smtpPassword ?? config.smtpPassword;
  const stored: StoredEmailSettings = {
    ...input,
    smtpPassword: input.smtpPassword ? input.smtpPassword : currentPassword,
  };
  db.prepare('INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)').run(
    EMAIL_SETTINGS_META_KEY,
    JSON.stringify(stored),
  );
  return toView(stored);
}

import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { SiteSettings } from '../shared/types';

const SITE_SETTINGS_META_KEY = 'site_settings';

export const siteSettingsInputSchema = z.object({
  catalogAddGoesToCheckout: z.boolean(),
});

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  // Modo seguro ligado: adicionar no catálogo vai direto ao checkout.
  // Desligar volta ao fluxo anterior (revisão do carrinho antes de pagar).
  catalogAddGoesToCheckout: true,
};

export function getSiteSettings(db: DatabaseSync): SiteSettings {
  const row = db.prepare('SELECT valor FROM meta WHERE chave = ?').get(SITE_SETTINGS_META_KEY) as
    | { valor: string }
    | undefined;
  if (!row) return { ...DEFAULT_SITE_SETTINGS };

  try {
    const parsed = siteSettingsInputSchema.safeParse(JSON.parse(row.valor));
    return parsed.success ? parsed.data : { ...DEFAULT_SITE_SETTINGS };
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

export function saveSiteSettings(
  db: DatabaseSync,
  input: z.infer<typeof siteSettingsInputSchema>,
): SiteSettings {
  db.prepare('INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)').run(
    SITE_SETTINGS_META_KEY,
    JSON.stringify(input),
  );
  return input;
}

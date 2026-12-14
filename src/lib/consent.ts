export const CONSENT_STORAGE_KEY = 'loja:consentimento';
export const CONSENT_VERSION = 1;

export interface ConsentChoices {
  analise: boolean;
  marketing: boolean;
  clarity: boolean;
}

export interface StoredConsent extends ConsentChoices {
  versao: number;
  data: string;
}

function defaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function readConsent(storage: Storage | undefined = defaultStorage()): StoredConsent | null {
  if (!storage) return null;

  try {
    const raw = storage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredConsent>;
    if (parsed.versao !== CONSENT_VERSION) return null;
    if (typeof parsed.analise !== 'boolean' || typeof parsed.marketing !== 'boolean' || typeof parsed.clarity !== 'boolean') return null;

    return {
      versao: CONSENT_VERSION,
      data: typeof parsed.data === 'string' ? parsed.data : new Date(0).toISOString(),
      analise: parsed.analise,
      marketing: parsed.marketing,
      clarity: parsed.clarity,
    };
  } catch {
    return null;
  }
}

export function writeConsent(
  choices: ConsentChoices,
  storage: Storage | undefined = defaultStorage(),
): StoredConsent | null {
  if (!storage) return null;

  const value: StoredConsent = {
    versao: CONSENT_VERSION,
    data: new Date().toISOString(),
    analise: choices.analise,
    marketing: choices.marketing,
    clarity: choices.clarity,
  };

  try {
    storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(value));
    return value;
  } catch {
    return null;
  }
}

export function clearConsent(storage: Storage | undefined = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // armazenamento indisponível
  }
}

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearConsent,
  readConsent,
  writeConsent,
  type ConsentChoices,
  type StoredConsent,
} from '../lib/consent';
import { getPublicTracking } from '../lib/api';

interface ConsentContextValue {
  consent: StoredConsent | null;
  decided: boolean;
  preferencesOpen: boolean;
  openPreferences(): void;
  closePreferences(): void;
  save(choices: ConsentChoices): void;
  acceptAll(): void;
  rejectOptional(): void;
  revoke(): void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<StoredConsent | null>(() => readConsent());
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  const openPreferences = useCallback(() => setPreferencesOpen(true), []);
  const closePreferences = useCallback(() => setPreferencesOpen(false), []);

  const save = useCallback((choices: ConsentChoices) => {
    const stored = writeConsent(choices);
    if (stored) {
      setConsent(stored);
      setPreferencesOpen(false);
    }
  }, []);

  const acceptAll = useCallback(() => {
    save({ analise: true, marketing: true, clarity: true });
  }, [save]);

  const rejectOptional = useCallback(() => {
    save({ analise: false, marketing: false, clarity: false });
  }, [save]);

  const revoke = useCallback(() => {
    clearConsent();
    setConsent(null);
    setPreferencesOpen(false);
  }, []);

  const value = useMemo<ConsentContextValue>(
    () => ({
      consent,
      decided: consent !== null,
      preferencesOpen,
      openPreferences,
      closePreferences,
      save,
      acceptAll,
      rejectOptional,
      revoke,
    }),
    [
      consent,
      preferencesOpen,
      openPreferences,
      closePreferences,
      save,
      acceptAll,
      rejectOptional,
      revoke,
    ],
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}

export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) {
    throw new Error('useConsent precisa estar dentro de ConsentProvider');
  }
  return context;
}

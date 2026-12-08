import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { PublicTrackingSettings } from '../../shared/types';
import { getPublicTracking } from '../lib/api';
import {
  loadGa4,
  loadGoogleAds,
  loadMetaPixel,
  sendTrackingEvent,
  type TrackingEventName,
  type TrackingPayload,
} from '../lib/tracking';
import { useConsent } from './ConsentContext';

interface TrackingContextValue {
  ready: boolean;
  track(event: TrackingEventName, payload?: TrackingPayload): boolean;
}

const TrackingContext = createContext<TrackingContextValue | null>(null);

function normalize(value: PublicTrackingSettings): PublicTrackingSettings {
  return {
    metaPixelId: typeof value.metaPixelId === 'string' ? value.metaPixelId : null,
    googleAds:
      value.googleAds &&
      typeof value.googleAds.id === 'string' &&
      typeof value.googleAds.rotulo === 'string'
        ? { id: value.googleAds.id, rotulo: value.googleAds.rotulo }
        : null,
    ga4Id: typeof value.ga4Id === 'string' ? value.ga4Id : null,
  };
}

export function TrackingProvider({ children }: { children: ReactNode }) {
  const { consent } = useConsent();
  const [settings, setSettings] = useState<PublicTrackingSettings | null>(null);
  const [readyTick, setReadyTick] = useState(0);

  const marketing = consent?.marketing ?? false;
  const analise = consent?.analise ?? false;

  useEffect(() => {
    let active = true;
    getPublicTracking()
      .then((value) => {
        if (active) setSettings(normalize(value));
      })
      .catch(() => {
        // sem configuração de rastreamento a loja segue funcionando
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!settings) return;

    if (marketing && settings.metaPixelId) loadMetaPixel(settings.metaPixelId);
    if (marketing && settings.googleAds) loadGoogleAds(settings.googleAds.id);
    if (analise && settings.ga4Id) loadGa4(settings.ga4Id);

    setReadyTick((value) => value + 1);
  }, [settings, marketing, analise]);

  const track = useCallback(
    (event: TrackingEventName, payload: TrackingPayload = {}) => {
      if (!settings || !consent) return false;
      return sendTrackingEvent(event, payload, settings, { marketing, analise });
    },
    [settings, consent, marketing, analise],
  );

  const value = useMemo<TrackingContextValue>(
    () => ({ ready: settings !== null && readyTick > 0, track }),
    [settings, readyTick, track],
  );

  return <TrackingContext.Provider value={value}>{children}</TrackingContext.Provider>;
}

export function useTracking(): TrackingContextValue {
  const context = useContext(TrackingContext);
  if (!context) {
    throw new Error('useTracking precisa estar dentro de TrackingProvider');
  }
  return context;
}

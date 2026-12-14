import type { OrderView, PublicTrackingSettings, PurchasePlatform } from '../../shared/types';

export type TrackingEventName =
  | 'PageView'
  | 'ViewContent'
  | 'AddToCart'
  | 'InitiateCheckout'
  | 'Purchase';

export interface TrackingProduct {
  id: string;
  nome: string;
  precoCentavos: number;
  quantidade?: number;
}

export interface TrackingPayload {
  orderId?: string;
  items?: TrackingProduct[];
  valueCents?: number;
  pagePath?: string;
  pageTitle?: string;
  metadata?: {
    origem?: string;
    campanha?: string;
    plataforma?: string;
  };
}

export interface TrackingPermissions {
  marketing: boolean;
  analise: boolean;
  clarity: boolean;
}

interface FbqFunction {
  (...args: unknown[]): void;
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
}

declare global {
  interface Window {
    fbq?: FbqFunction;
    _fbq?: FbqFunction;
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
    clarity?: {
      queue: unknown[][];
      event: (type: string, data: unknown) => void;
      init: (id: string) => void;
    };
  }
}

const loadedTags = new Set<string>();

function appendScript(key: string, src: string): void {
  if (document.querySelector(`script[data-tracking="${key}"]`)) return;
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  script.dataset.tracking = key;
  document.head.appendChild(script);
}

function ensureFbq(): void {
  if (window.fbq) return;

  const fbq = ((...args: unknown[]) => {
    fbq.queue?.push(args);
  }) as FbqFunction;
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = '2.0';

  window.fbq = fbq;
  window._fbq = fbq;
  appendScript('meta-sdk', 'https://connect.facebook.net/en_US/fbevents.js');
}

function ensureGtag(): void {
  window.dataLayer = window.dataLayer ?? [];
  if (!window.gtag) {
    window.gtag = (...args: unknown[]) => {
      window.dataLayer?.push(args);
    };
  }
}

export function loadMetaPixel(pixelId: string): void {
  const key = `meta:${pixelId}`;
  if (loadedTags.has(key)) return;

  ensureFbq();
  window.fbq?.('init', pixelId);
  loadedTags.add(key);
}

export function loadGa4(measurementId: string): void {
  const key = `ga4:${measurementId}`;
  if (loadedTags.has(key)) return;

  ensureGtag();
  appendScript(`gtag-${measurementId}`, `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`);
  window.gtag?.('js', new Date());
  window.gtag?.('config', measurementId, { send_page_view: false });
  loadedTags.add(key);
}

export function loadGoogleAds(adsId: string): void {
  const key = `ads:${adsId}`;
  if (loadedTags.has(key)) return;

  ensureGtag();
  appendScript(`gtag-${adsId}`, `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(adsId)}`);
  window.gtag?.('js', new Date());
  window.gtag?.('config', adsId);
  loadedTags.add(key);
}

const GA4_EVENT_NAMES: Record<TrackingEventName, string> = {
  PageView: 'page_view',
  ViewContent: 'view_item',
  AddToCart: 'add_to_cart',
  InitiateCheckout: 'begin_checkout',
  Purchase: 'purchase',
};

// Microsoft Clarity
const CLARITY_KEY_NAME = 'clarity';

export function getClarityKey(): string {
  return CLARITY_KEY_NAME;
}

// Carregar script do Clarity
export function loadClarity(clarityProjectId: string): void {
  const key = `clarity:${clarityProjectId}`;
  if (loadedTags.has(key)) return;

  // Inicializar Clarity window object se não existir
  const clarityInstance: ClarityWindow = window.clarity as ClarityWindow || ((...args: unknown[]) => {
    clarityInstance.queue?.push(args);
  });
  clarityInstance.queue = clarityInstance.queue || [];
  window.clarity = clarityInstance;

  appendScript(key, `https://www.clarity.ms/tag/tag.js?id=${clarityProjectId}`);
  window.clarity?.init(clarityProjectId);
  loadedTags.add(key);
}

interface ClarityWindow {
  queue: unknown[][];
  event: (type: string, data: unknown) => void;
  init: (id: string) => void;
}

// Definições de eventos Clarity
const CLARITY_EVENT_NAMES: Record<TrackingEventName, string> = {
  PageView: 'clarity_page_view',
  ViewContent: 'clarity_view_content',
  AddToCart: 'clarity_add_to_cart',
  InitiateCheckout: 'clarity_initiate_checkout',
  Purchase: 'clarity_purchase',
};

function metaParams(payload: TrackingPayload): Record<string, unknown> {
  const params: Record<string, unknown> = { currency: 'BRL' };

  if (payload.valueCents !== undefined) params.value = payload.valueCents / 100;
  if (payload.orderId) params.order_id = payload.orderId;
  if (payload.items && payload.items.length > 0) {
    params.content_ids = payload.items.map((item) => item.id);
    params.content_type = 'product';
    params.content_name = payload.items.map((item) => item.nome).join(', ');
    params.num_items = payload.items.reduce((total, item) => total + (item.quantidade ?? 1), 0);
  }

  return params;
}

function ga4Items(payload: TrackingPayload) {
  return payload.items?.map((item) => ({
    item_id: item.id,
    item_name: item.nome,
    price: item.precoCentavos / 100,
    quantity: item.quantidade ?? 1,
  }));
}

function ga4Params(payload: TrackingPayload): Record<string, unknown> {
  const params: Record<string, unknown> = { currency: 'BRL' };

  if (payload.valueCents !== undefined) params.value = payload.valueCents / 100;
  if (payload.orderId) params.transaction_id = payload.orderId;
  if (payload.pagePath) {
    params.page_path = payload.pagePath;
    params.page_location = `${window.location.origin}${payload.pagePath}`;
  }
  if (payload.pageTitle) params.page_title = payload.pageTitle;

  const items = ga4Items(payload);
  if (items && items.length > 0) params.items = items;

  return params;
}

export interface PurchaseSentPlatforms {
  meta: boolean;
  ga4: boolean;
  ads: boolean;
}

const funnelLog: { event: TrackingEventName; at: string }[] = [];

function appendFunnelEvent(event: TrackingEventName): void {
  funnelLog.push({ event, at: new Date().toISOString() });
  while (funnelLog.length > 50) funnelLog.shift();
}

export function getFunnelEvents(): { event: TrackingEventName; at: string }[] {
  return funnelLog.map((entry) => ({ ...entry }));
}

const FUNNEL_SESSION_KEY = 'loja:funil-sessao';
let funnelSessionFallback: string | null = null;

function createFunnelSessionId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // segue para o identificador alternativo abaixo
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getFunnelSessionId(): string {
  let storage: Storage | undefined;
  try {
    storage = globalThis.sessionStorage;
  } catch {
    storage = undefined;
  }

  if (storage) {
    try {
      const existing = storage.getItem(FUNNEL_SESSION_KEY);
      if (existing) {
        funnelSessionFallback = existing;
        return existing;
      }
    } catch {
      // armazenamento indisponível: usa a variável de módulo abaixo
    }
  }

  if (!funnelSessionFallback) funnelSessionFallback = createFunnelSessionId();

  if (storage) {
    try {
      storage.setItem(FUNNEL_SESSION_KEY, funnelSessionFallback);
    } catch {
      // armazenamento indisponível: a sessão segue só em memória
    }
  }

  return funnelSessionFallback;
}

export function sendPurchaseConversion(
  payload: TrackingPayload,
  settings: PublicTrackingSettings,
  permissions: TrackingPermissions,
  only?: PurchasePlatform[],
): PurchaseSentPlatforms {
  const requested: PurchasePlatform[] = only?.length ? only : ['meta', 'ga4', 'ads'];
  const result: PurchaseSentPlatforms = { meta: false, ga4: false, ads: false };

  if (requested.includes('meta') && permissions.marketing && settings.metaPixelId) {
    window.fbq?.(
      'track',
      'Purchase',
      metaParams(payload),
      payload.orderId ? { eventID: payload.orderId } : undefined,
    );
    result.meta = true;
  }

  if (requested.includes('ga4') && permissions.analise && settings.ga4Id) {
    window.gtag?.('event', GA4_EVENT_NAMES.Purchase, ga4Params(payload));
    result.ga4 = true;
  }

  if (requested.includes('ads') && permissions.marketing && settings.googleAds) {
    const { id, rotulo } = settings.googleAds;
    if (rotulo) {
      window.gtag?.('event', 'conversion', {
        send_to: `${id}/${rotulo}`,
        value: (payload.valueCents ?? 0) / 100,
        currency: 'BRL',
        transaction_id: payload.orderId,
      });
      result.ads = true;
    }
  }

  if (result.meta || result.ga4 || result.ads) appendFunnelEvent('Purchase');

  return result;
}

export interface TrackingPermissions {
  marketing: boolean;
  analise: boolean;
  clarity: boolean;
}

export function sendTrackingEvent(
  event: TrackingEventName,
  payload: TrackingPayload,
  settings: PublicTrackingSettings,
  permissions: TrackingPermissions,
): boolean {
  if (event === 'Purchase') {
    const result = sendPurchaseConversion(payload, settings, permissions);
    return result.meta || result.ga4 || result.ads;
  }

  let sent = false;

  if (permissions.marketing && settings.metaPixelId) {
    if (event === 'PageView') {
      window.fbq?.('track', 'PageView');
    } else {
      window.fbq?.(
        'track',
        event,
        metaParams(payload),
        payload.orderId ? { eventID: payload.orderId } : undefined,
      );
    }
    sent = true;
  }

  if (permissions.analise && settings.ga4Id) {
    window.gtag?.('event', GA4_EVENT_NAMES[event], ga4Params(payload));
    sent = true;
  }

  if (permissions.clarity && settings.clarityProjectId && window.clarity) {
    const clarityEvent = CLARITY_EVENT_NAMES[event];
    if (clarityEvent) {
      window.clarity.event(clarityEvent, {
        page_path: payload.pagePath,
        page_title: payload.pageTitle,
        ...(payload.metadata && { ...payload.metadata }),
      });
    }
    sent = true;
  }

  if (sent) appendFunnelEvent(event);

  return sent;
}

const PURCHASE_TRACKED_PREFIX = 'loja:rastreamento:compra:';

export function wasPurchaseTracked(
  orderId: string,
  storage: Storage | undefined = safeStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(`${PURCHASE_TRACKED_PREFIX}${orderId}`) === '1';
  } catch {
    return false;
  }
}

export function markPurchaseTracked(
  orderId: string,
  storage: Storage | undefined = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(`${PURCHASE_TRACKED_PREFIX}${orderId}`, '1');
  } catch {
    // armazenamento indisponível: o evento pode repetir na próxima visita
  }
}

export function wasPlatformTracked(
  orderId: string,
  platform: PurchasePlatform,
  storage: Storage | undefined = safeStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(`${PURCHASE_TRACKED_PREFIX}${orderId}:${platform}`) === '1';
  } catch {
    return false;
  }
}

export function markPlatformTracked(
  orderId: string,
  platform: PurchasePlatform,
  storage: Storage | undefined = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(`${PURCHASE_TRACKED_PREFIX}${orderId}:${platform}`, '1');
  } catch {
    // armazenamento indisponível: o evento pode repetir na próxima visita
  }
}

/**
 * Envia a conversão de compra (Purchase) por plataforma, uma vez por pedido
 * e plataforma. Chamar quando o pedido está totalmente pago. Retorna o mapa
 * do que foi enviado nesta chamada; `onPlatformSent` também é chamado para
 * plataformas pedidas já marcadas localmente (cura o registro no servidor).
 */
export function trackPurchaseConversion(
  trackPurchase: (payload: TrackingPayload, only?: PurchasePlatform[]) => PurchaseSentPlatforms,
  order: Pick<OrderView, 'id' | 'totalCents' | 'purchases'>,
  options?: { only?: PurchasePlatform[]; onPlatformSent?: (platform: PurchasePlatform) => void },
): PurchaseSentPlatforms {
  const requested: PurchasePlatform[] = options?.only?.length
    ? options.only
    : ['meta', 'ga4', 'ads'];
  const result: PurchaseSentPlatforms = { meta: false, ga4: false, ads: false };

  const pendingLocal = requested.filter((platform) => !wasPlatformTracked(order.id, platform));

  if (pendingLocal.length > 0) {
    const sent = trackPurchase(
      {
        orderId: order.id,
        valueCents: order.totalCents,
        items: order.purchases.map((purchase) => ({
          id: purchase.productId,
          nome: purchase.title,
          precoCentavos: purchase.amountCents,
        })),
      },
      pendingLocal,
    );

    for (const platform of pendingLocal) {
      if (sent[platform]) {
        markPlatformTracked(order.id, platform);
        result[platform] = true;
      }
    }
  }

  for (const platform of requested) {
    if (wasPlatformTracked(order.id, platform)) options?.onPlatformSent?.(platform);
  }

  return result;
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function resetTracking(): void {
  loadedTags.clear();
  funnelLog.length = 0;
  funnelSessionFallback = null;
  document.querySelectorAll('script[data-tracking]').forEach((script) => script.remove());
  delete window.fbq;
  delete window._fbq;
  delete window.gtag;
  delete window.dataLayer;
}

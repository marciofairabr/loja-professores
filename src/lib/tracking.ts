import type { OrderView, PublicTrackingSettings } from '../../shared/types';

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
}

export interface TrackingPermissions {
  marketing: boolean;
  analise: boolean;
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

export function sendTrackingEvent(
  event: TrackingEventName,
  payload: TrackingPayload,
  settings: PublicTrackingSettings,
  permissions: TrackingPermissions,
): boolean {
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

  if (permissions.marketing && settings.googleAds && event === 'Purchase') {
    const { id, rotulo } = settings.googleAds;
    if (rotulo) {
      window.gtag?.('event', 'conversion', {
        send_to: `${id}/${rotulo}`,
        value: (payload.valueCents ?? 0) / 100,
        currency: 'BRL',
        transaction_id: payload.orderId,
      });
      sent = true;
    }
  }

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

/**
 * Envia a conversão de compra (Purchase) para Meta, GA4 e Google Ads uma
 * única vez por pedido. Chamar quando o pedido está totalmente pago — no
 * card "Tudo pago" do checkout ou na tela de confirmação, de onde o cliente
 * segue para a área de membros. Retorna true apenas se enviou agora.
 */
export function trackPurchaseConversion(
  track: (event: TrackingEventName, payload?: TrackingPayload) => boolean,
  order: Pick<OrderView, 'id' | 'totalCents' | 'purchases'>,
): boolean {
  if (wasPurchaseTracked(order.id)) return false;

  const sent = track('Purchase', {
    orderId: order.id,
    valueCents: order.totalCents,
    items: order.purchases.map((purchase) => ({
      id: purchase.productId,
      nome: purchase.title,
      precoCentavos: purchase.amountCents,
    })),
  });

  if (sent) markPurchaseTracked(order.id);
  return sent;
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
  document.querySelectorAll('script[data-tracking]').forEach((script) => script.remove());
  delete window.fbq;
  delete window._fbq;
  delete window.gtag;
  delete window.dataLayer;
}

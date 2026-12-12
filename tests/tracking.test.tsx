// @vitest-environment jsdom
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from '../src/lib/consent';
import {
  getFunnelEvents,
  loadGa4,
  loadMetaPixel,
  resetTracking,
  sendPurchaseConversion,
  sendTrackingEvent,
  wasPlatformTracked,
  wasPurchaseTracked,
  markPurchaseTracked,
  trackPurchaseConversion,
} from '../src/lib/tracking';
import { renderApp } from './helpers/render-app';

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function grantConsent(choices: { analise: boolean; marketing: boolean }) {
  localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({
      versao: CONSENT_VERSION,
      data: new Date().toISOString(),
      ...choices,
    }),
  );
}

beforeEach(() => {
  resetTracking();
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    if (url === '/api/tracking') {
      return json({
        metaPixelId: '123456789012345',
        googleAds: { id: 'AW-123456789', rotulo: 'AbC123xyz' },
        ga4Id: 'G-ABCD1234',
      });
    }
    return json({ ok: true, mode: 'demo' });
  });
});

describe('carregamento de pixels', () => {
  it('inicializa o Meta Pixel uma única vez', () => {
    loadMetaPixel('123456789012345');
    loadMetaPixel('123456789012345');

    expect(window.fbq?.queue).toContainEqual(['init', '123456789012345']);
    expect(document.querySelectorAll('script[data-tracking="meta-sdk"]')).toHaveLength(1);
  });

  it('configura o GA4 sem disparar page_view automático', () => {
    loadGa4('G-ABCD1234');

    expect(window.dataLayer).toContainEqual(['config', 'G-ABCD1234', { send_page_view: false }]);
    expect(document.querySelector('script[data-tracking="gtag-G-ABCD1234"]')).toHaveAttribute(
      'src',
      'https://www.googletagmanager.com/gtag/js?id=G-ABCD1234',
    );
  });

  it('envia compra para Meta, GA4 e Google Ads', () => {
    loadMetaPixel('123456789012345');
    loadGa4('G-ABCD1234');

    const sent = sendTrackingEvent(
      'Purchase',
      {
        orderId: 'o1',
        valueCents: 6980,
        items: [{ id: 'p1', nome: 'Funções na prática', precoCentavos: 6980 }],
      },
      {
        metaPixelId: '123456789012345',
        googleAds: { id: 'AW-123456789', rotulo: 'AbC123xyz' },
        ga4Id: 'G-ABCD1234',
      },
      { marketing: true, analise: true },
    );

    expect(sent).toBe(true);
    expect(window.fbq?.queue).toContainEqual([
      'track',
      'Purchase',
      expect.objectContaining({ value: 69.8, order_id: 'o1', currency: 'BRL' }),
      { eventID: 'o1' },
    ]);
    expect(window.dataLayer).toContainEqual([
      'event',
      'purchase',
      expect.objectContaining({ transaction_id: 'o1', value: 69.8 }),
    ]);
    expect(window.dataLayer).toContainEqual([
      'event',
      'conversion',
      expect.objectContaining({ send_to: 'AW-123456789/AbC123xyz', transaction_id: 'o1' }),
    ]);
  });

  it('não envia nada sem a categoria de consentimento', () => {
    loadMetaPixel('123456789012345');
    loadGa4('G-ABCD1234');

    const sent = sendTrackingEvent(
      'ViewContent',
      { items: [{ id: 'p1', nome: 'Material', precoCentavos: 2990 }] },
      {
        metaPixelId: '123456789012345',
        googleAds: { id: 'AW-123456789', rotulo: 'AbC123xyz' },
        ga4Id: 'G-ABCD1234',
      },
      { marketing: false, analise: false },
    );

    expect(sent).toBe(false);
    expect(window.fbq?.queue).not.toContainEqual(expect.arrayContaining(['track']));
    expect(window.dataLayer).not.toContainEqual(expect.arrayContaining(['event']));
  });

  it('registra a compra uma vez por pedido', () => {
    const storage = window.localStorage;
    expect(wasPurchaseTracked('o1', storage)).toBe(false);

    markPurchaseTracked('o1', storage);
    expect(wasPurchaseTracked('o1', storage)).toBe(true);
    expect(wasPurchaseTracked('o2', storage)).toBe(false);
  });
});

describe('rastreamento com consentimento', () => {
  it('não carrega tags antes do visitante decidir', async () => {
    renderApp();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/tracking', expect.anything()));
    expect(window.fbq).toBeUndefined();
    expect(document.querySelector('script[data-tracking]')).toBeNull();
  });

  it('carrega Meta e envia page view quando marketing é aceito', async () => {
    grantConsent({ analise: false, marketing: true });
    renderApp();

    await waitFor(() =>
      expect(window.fbq?.queue).toContainEqual(['init', '123456789012345']),
    );
    await waitFor(() => expect(window.fbq?.queue).toContainEqual(['track', 'PageView']));
    expect(window.dataLayer).not.toContainEqual(['config', 'G-ABCD1234', { send_page_view: false }]);
  });

  it('carrega GA4 apenas com consentimento de análise', async () => {
    grantConsent({ analise: true, marketing: false });
    renderApp();

    await waitFor(() =>
      expect(window.dataLayer).toContainEqual([
        'config',
        'G-ABCD1234',
        { send_page_view: false },
      ]),
    );
    await waitFor(() =>
      expect(window.dataLayer).toContainEqual(
        expect.arrayContaining(['event', 'page_view']),
      ),
    );
    expect(window.fbq).toBeUndefined();
  });

  it('não carrega marketing quando só análise foi aceita', async () => {
    grantConsent({ analise: true, marketing: false });
    renderApp();

    await waitFor(() =>
      expect(window.dataLayer).toContainEqual([
        'config',
        'G-ABCD1234',
        { send_page_view: false },
      ]),
    );
    expect(window.fbq).toBeUndefined();
    expect(document.querySelector('script[data-tracking="meta-sdk"]')).toBeNull();
  });
});

describe('conversão de compra (trackPurchaseConversion)', () => {
  const order = {
    id: 'o9',
    totalCents: 6780,
    purchases: [
      {
        id: 'c1',
        provider: 'kiwify' as const,
        status: 'pago' as const,
        amountCents: 3990,
        title: 'Funções na prática',
        checkoutUrl: 'https://pay.kiwify.com.br/x',
        productId: 'matematica-8ano-funcoes',
      },
      {
        id: 'c2',
        provider: 'hotmart' as const,
        status: 'pago' as const,
        amountCents: 2790,
        title: 'Antiguidade sem mistério',
        checkoutUrl: 'https://pay.hotmart.com/x',
        productId: 'historia-6ano-antiguidade',
      },
    ],
  };

  it('envia o Purchase uma única vez por pedido, com valor e itens', () => {
    const trackPurchase = vi.fn(() => ({ meta: true, ga4: true, ads: true }));

    expect(trackPurchaseConversion(trackPurchase, order)).toEqual({
      meta: true,
      ga4: true,
      ads: true,
    });
    expect(trackPurchase).toHaveBeenCalledTimes(1);
    expect(trackPurchase).toHaveBeenCalledWith(
      {
        orderId: 'o9',
        valueCents: 6780,
        items: [
          { id: 'matematica-8ano-funcoes', nome: 'Funções na prática', precoCentavos: 3990 },
          { id: 'historia-6ano-antiguidade', nome: 'Antiguidade sem mistério', precoCentavos: 2790 },
        ],
      },
      ['meta', 'ga4', 'ads'],
    );
    expect(wasPlatformTracked('o9', 'meta')).toBe(true);
    expect(wasPlatformTracked('o9', 'ga4')).toBe(true);
    expect(wasPlatformTracked('o9', 'ads')).toBe(true);

    expect(trackPurchaseConversion(trackPurchase, order)).toEqual({
      meta: false,
      ga4: false,
      ads: false,
    });
    expect(trackPurchase).toHaveBeenCalledTimes(1);
  });

  it('tenta de novo quando o envio não confirma (sem pixels/consentimento)', () => {
    const trackPurchase = vi.fn(() => ({ meta: false, ga4: false, ads: false }));

    expect(trackPurchaseConversion(trackPurchase, order)).toEqual({
      meta: false,
      ga4: false,
      ads: false,
    });
    expect(wasPlatformTracked('o9', 'meta')).toBe(false);
    expect(wasPlatformTracked('o9', 'ga4')).toBe(false);
    expect(wasPlatformTracked('o9', 'ads')).toBe(false);

    trackPurchase.mockReturnValue({ meta: true, ga4: true, ads: true });
    expect(trackPurchaseConversion(trackPurchase, order)).toEqual({
      meta: true,
      ga4: true,
      ads: true,
    });
    expect(trackPurchase).toHaveBeenCalledTimes(2);
  });

  it('dispara por plataforma pendente e cura o servidor para as já enviadas', () => {
    const onPlatformSent = vi.fn();
    const trackPurchase = vi
      .fn()
      .mockImplementationOnce(() => ({ meta: true, ga4: true, ads: false }))
      .mockImplementationOnce(() => ({ meta: false, ga4: false, ads: true }))
      .mockImplementation(() => ({ meta: true, ga4: true, ads: true }));

    const first = trackPurchaseConversion(trackPurchase, order, { onPlatformSent });
    expect(first).toEqual({ meta: true, ga4: true, ads: false });
    expect(onPlatformSent.mock.calls).toEqual([['meta'], ['ga4']]);

    onPlatformSent.mockClear();
    const second = trackPurchaseConversion(trackPurchase, order, {
      only: ['ads'],
      onPlatformSent,
    });
    expect(second).toEqual({ meta: false, ga4: false, ads: true });
    expect(trackPurchase).toHaveBeenLastCalledWith(expect.objectContaining({ orderId: 'o9' }), [
      'ads',
    ]);
    expect(onPlatformSent.mock.calls).toEqual([['ads']]);

    onPlatformSent.mockClear();
    const callsBefore = trackPurchase.mock.calls.length;
    const third = trackPurchaseConversion(trackPurchase, order, { onPlatformSent });
    expect(third).toEqual({ meta: false, ga4: false, ads: false });
    expect(trackPurchase.mock.calls).toHaveLength(callsBefore);
    expect(onPlatformSent.mock.calls).toEqual([['meta'], ['ga4'], ['ads']]);
  });
});

describe('envio seletivo de compra (sendPurchaseConversion) e log do funil', () => {
  const settings = {
    metaPixelId: '123456789012345',
    googleAds: { id: 'AW-123456789', rotulo: 'AbC123xyz' },
    ga4Id: 'G-ABCD1234',
  };

  it("com only:['ga4'] envia somente o GA4", () => {
    loadMetaPixel('123456789012345');
    loadGa4('G-ABCD1234');

    const result = sendPurchaseConversion(
      {
        orderId: 'o1',
        valueCents: 6980,
        items: [{ id: 'p1', nome: 'Funções na prática', precoCentavos: 6980 }],
      },
      settings,
      { marketing: true, analise: true },
      ['ga4'],
    );

    expect(result).toEqual({ meta: false, ga4: true, ads: false });
    expect(window.dataLayer).toContainEqual([
      'event',
      'purchase',
      expect.objectContaining({ transaction_id: 'o1', value: 69.8 }),
    ]);
    expect(window.dataLayer).not.toContainEqual(
      expect.arrayContaining(['event', 'conversion']),
    );
    expect(window.fbq?.queue).not.toContainEqual(expect.arrayContaining(['track', 'Purchase']));
  });

  it('registra no log do funil apenas envios confirmados, uma vez por chamada', () => {
    loadMetaPixel('123456789012345');
    loadGa4('G-ABCD1234');

    const settingsFull = {
      metaPixelId: '123456789012345',
      googleAds: { id: 'AW-123456789', rotulo: 'AbC123xyz' },
      ga4Id: 'G-ABCD1234',
    };

    sendTrackingEvent(
      'ViewContent',
      { items: [{ id: 'p1', nome: 'Material', precoCentavos: 2990 }] },
      settingsFull,
      { marketing: false, analise: false },
    );
    expect(getFunnelEvents().map((entry) => entry.event)).not.toContain('ViewContent');

    sendTrackingEvent(
      'ViewContent',
      { items: [{ id: 'p1', nome: 'Material', precoCentavos: 2990 }] },
      settingsFull,
      { marketing: true, analise: true },
    );
    expect(getFunnelEvents()).toContainEqual({
      event: 'ViewContent',
      at: expect.any(String),
    });

    sendTrackingEvent(
      'Purchase',
      { orderId: 'o1', valueCents: 6980, items: [] },
      settingsFull,
      { marketing: true, analise: true },
    );
    const purchaseEntries = getFunnelEvents().filter((entry) => entry.event === 'Purchase');
    expect(purchaseEntries).toHaveLength(1);
  });
});

// @vitest-environment jsdom
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from '../src/lib/consent';
import {
  loadGa4,
  loadMetaPixel,
  resetTracking,
  sendTrackingEvent,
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
    const track = vi.fn(() => true);

    expect(trackPurchaseConversion(track, order)).toBe(true);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('Purchase', {
      orderId: 'o9',
      valueCents: 6780,
      items: [
        { id: 'matematica-8ano-funcoes', nome: 'Funções na prática', precoCentavos: 3990 },
        { id: 'historia-6ano-antiguidade', nome: 'Antiguidade sem mistério', precoCentavos: 2790 },
      ],
    });
    expect(wasPurchaseTracked('o9')).toBe(true);

    expect(trackPurchaseConversion(track, order)).toBe(false);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('tenta de novo quando o envio não confirma (sem pixels/consentimento)', () => {
    const track = vi.fn(() => false);

    expect(trackPurchaseConversion(track, order)).toBe(false);
    expect(wasPurchaseTracked('o9')).toBe(false);

    track.mockReturnValue(true);
    expect(trackPurchaseConversion(track, order)).toBe(true);
    expect(track).toHaveBeenCalledTimes(2);
  });
});

// @vitest-environment jsdom
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from '../src/lib/consent';
import { resetTracking } from '../src/lib/tracking';
import { renderApp } from './helpers/render-app';

interface ConversionSentBody {
  orderId: string;
  platform: string;
  consent: { decided: boolean; analise: boolean | null; marketing: boolean | null };
}

let conversionSentBodies: ConversionSentBody[] = [];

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
  sessionStorage.clear();
  conversionSentBodies = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === '/api/tracking') {
      return json({
        metaPixelId: '123456789012345',
        ga4Id: 'G-ABCD1234',
        googleAds: { id: 'AW-123456789', rotulo: 'AbC123xyz' },
      });
    }
    if (url === '/api/health') return json({ ok: true, mode: 'demo' });
    if (url === '/api/members/library') {
      return json({
        member: { id: 'm1', email: 'comprador@exemplo.com', name: 'Comprador Teste' },
        products: [],
      });
    }
    if (url === '/api/members/pending-conversions') {
      return json({
        orders: [
          {
            order: {
              id: 'o9',
              status: 'pago',
              totalCents: 3990,
              createdAt: '2026-12-11T00:00:00.000Z',
              purchases: [
                {
                  id: 'c1',
                  provider: 'kiwify',
                  status: 'pago',
                  amountCents: 3990,
                  title: 'Funções na prática',
                  checkoutUrl: 'https://pay.kiwify.com.br/x',
                  productId: 'matematica-8ano-funcoes',
                },
              ],
            },
            platforms: ['meta', 'ga4', 'ads'],
          },
        ],
      });
    }
    if (url === '/api/tracking/conversion-sent') {
      conversionSentBodies.push(JSON.parse(String(init?.body ?? '{}')) as ConversionSentBody);
      return json({ ok: true, changed: true });
    }
    return json({ error: 'not found' }, 404);
  });
});

describe('MembersPage dispara conversões pendentes', () => {
  it('com consentimento só de análise envia apenas o GA4', async () => {
    grantConsent({ analise: true, marketing: false });
    renderApp({ path: '/membros' });

    await waitFor(() =>
      expect(window.dataLayer).toContainEqual([
        'event',
        'purchase',
        expect.objectContaining({ transaction_id: 'o9' }),
      ]),
    );
    await waitFor(() =>
      expect(conversionSentBodies.map((body) => body.platform)).toContain('ga4'),
    );

    expect(window.fbq?.queue ?? []).not.toContainEqual(
      expect.arrayContaining(['track', 'Purchase']),
    );
    expect(conversionSentBodies.map((body) => body.platform)).not.toContain('meta');
    expect(conversionSentBodies.map((body) => body.platform)).not.toContain('ads');
    expect(conversionSentBodies.filter((body) => body.platform === 'ga4')).toHaveLength(1);
  });

  it('com consentimento de análise e marketing envia Meta, GA4 e Ads uma vez', async () => {
    grantConsent({ analise: true, marketing: true });
    renderApp({ path: '/membros' });

    await waitFor(() =>
      expect(window.fbq?.queue).toContainEqual([
        'track',
        'Purchase',
        expect.objectContaining({ order_id: 'o9' }),
        { eventID: 'o9' },
      ]),
    );
    await waitFor(() =>
      expect(conversionSentBodies.map((body) => body.platform)).toEqual(
        expect.arrayContaining(['meta', 'ga4', 'ads']),
      ),
    );

    const purchases = (window.dataLayer ?? []).filter(
      (entry) => Array.isArray(entry) && entry[0] === 'event' && entry[1] === 'purchase',
    );
    expect(purchases).toHaveLength(1);
    expect(conversionSentBodies).toHaveLength(3);
  });
});

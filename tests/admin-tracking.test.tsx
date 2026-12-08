// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const defaults = {
  metaPixelId: '',
  metaAtivo: false,
  googleAdsId: '',
  googleAdsRotulo: '',
  googleAdsAtivo: false,
  ga4Id: '',
  ga4Ativo: false,
  atualizadoEm: null,
};

beforeEach(() => {
  fetchMock.mockReset();
  localStorage.clear();
});

describe('rastreamento no painel', () => {
  it('carrega e salva os identificadores das plataformas', async () => {
    let savedBody: unknown = null;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/admin/me') return json({ authenticated: true });
      if (url === '/api/admin/tracking' && (init?.method ?? 'GET') === 'GET') {
        return json(defaults);
      }
      if (url === '/api/admin/tracking' && init?.method === 'PUT') {
        savedBody = JSON.parse(String(init.body));
        return json({ ...(savedBody as object), atualizadoEm: '2026-12-07T12:00:00.000Z' });
      }
      if (url === '/api/tracking') {
        return json({ metaPixelId: null, googleAds: null, ga4Id: null });
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin/rastreamento' });

    expect(
      await screen.findByRole('heading', { name: /rastreamento e pixels/i }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/ID do pixel/i), {
      target: { value: '123456789012345' },
    });
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.change(screen.getByLabelText(/ID da tag/i), {
      target: { value: 'AW-123456789' },
    });
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    fireEvent.change(screen.getByLabelText(/ID de medição/i), {
      target: { value: 'G-ABCD1234' },
    });
    fireEvent.click(screen.getAllByRole('checkbox')[2]);
    fireEvent.click(screen.getByRole('button', { name: /salvar configurações/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/configurações salvas/i);
    expect(savedBody).toMatchObject({
      metaPixelId: '123456789012345',
      metaAtivo: true,
      googleAdsId: 'AW-123456789',
      googleAdsAtivo: true,
      ga4Id: 'G-ABCD1234',
      ga4Ativo: true,
    });
  });

  it('mostra os erros de validação devolvidos pela API', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/admin/me') return json({ authenticated: true });
      if (url === '/api/admin/tracking' && (init?.method ?? 'GET') === 'GET') {
        return json(defaults);
      }
      if (url === '/api/admin/tracking' && init?.method === 'PUT') {
        return json(
          {
            error: 'dados inválidos',
            issues: [{ path: ['metaPixelId'], message: 'Informe o ID do pixel antes de ativar a Meta.' }],
          },
          400,
        );
      }
      if (url === '/api/tracking') {
        return json({ metaPixelId: null, googleAds: null, ga4Id: null });
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin/rastreamento' });

    fireEvent.click((await screen.findAllByRole('checkbox', { name: /ativo/i }))[0]);
    fireEvent.click(screen.getByRole('button', { name: /salvar configurações/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/informe o id do pixel/i);
  });
});

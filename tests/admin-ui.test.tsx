// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEED_RECORDS } from '../shared/catalog/schema';
import { renderApp } from './helpers/render-app';

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

beforeEach(() => {
  fetchMock.mockReset();
});

describe('painel do admin', () => {
  it('sem sessão, /admin mostra login', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === '/api/admin/me'
        ? json({ error: 'não autenticado' }, 401)
        : json({ ok: true, mode: 'demo' }),
    );

    renderApp({ path: '/admin' });

    expect(
      await screen.findByRole('heading', { name: /entrar no painel/i }),
    ).toBeInTheDocument();
  });

  it('login leva à lista com rascunhos e preço', async () => {
    let loggedIn = false;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/login') {
        loggedIn = true;
        return json({ authenticated: true });
      }
      if (url === '/api/admin/me') {
        return loggedIn ? json({ authenticated: true }) : json({ error: 'não autenticado' }, 401);
      }
      if (url === '/api/admin/products') {
        return json([
          { ...SEED_RECORDS[0], status: 'publicado' },
          {
            ...SEED_RECORDS[1],
            status: 'rascunho',
            precoCentavos: 0,
            nome: 'Rascunho novo',
          },
        ]);
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin' });

    fireEvent.change(await screen.findByLabelText(/senha/i), {
      target: { value: 'demo-admin' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar/i }));

    expect((await screen.findAllByText('Rascunho novo')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sem preço').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Publicado').length).toBeGreaterThan(0);
  });

  it('mostra erro com senha incorreta', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/login') return json({ error: 'senha incorreta' }, 401);
      if (url === '/api/admin/me') return json({ error: 'não autenticado' }, 401);
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin/login' });
    fireEvent.change(await screen.findByLabelText(/senha/i), {
      target: { value: 'errada' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/senha incorreta/i);
  });
});

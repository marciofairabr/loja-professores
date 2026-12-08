// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEED_RECORDS } from '../shared/catalog/schema';
import { renderApp } from './helpers/render-app';

const fetchMock = vi.fn();
const product = SEED_RECORDS[0];
const publishUrl = `/api/admin/products/${encodeURIComponent(product.id)}/publicar`;
const deleteUrl = `/api/admin/products/${encodeURIComponent(product.id)}`;

vi.stubGlobal('fetch', fetchMock);

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function methodOf(init: RequestInit | undefined): string {
  return (init?.method ?? 'GET').toUpperCase();
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => json({ ok: true, mode: 'demo' }));
});

describe('ações na lista do admin', () => {
  it('publica um rascunho e atualiza a lista', async () => {
    let published = false;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/admin/me') return json({ authenticated: true });
      if (url === '/api/admin/products' && methodOf(init) === 'GET') {
        return json([{ ...product, status: published ? 'publicado' : 'rascunho' }]);
      }
      if (url === publishUrl && methodOf(init) === 'POST') {
        published = true;
        return json({ ...product, status: 'publicado' });
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin' });
    fireEvent.click((await screen.findAllByRole('button', { name: /publicar/i }))[0]);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/publicar'),
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect((await screen.findAllByText('Publicado')).length).toBeGreaterThan(0);
  });

  it('exclusão de produto vendido mostra o 409', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/admin/me') return json({ authenticated: true });
      if (url === '/api/admin/products' && methodOf(init) === 'GET') {
        return json([{ ...product, status: 'arquivado' }]);
      }
      if (url === deleteUrl && methodOf(init) === 'DELETE') {
        return json({ error: 'produto já vendido; arquive em vez de excluir' }, 409);
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin' });
    fireEvent.click((await screen.findAllByRole('button', { name: /excluir/i }))[0]);
    fireEvent.click(screen.getByRole('button', { name: /confirmar exclusão/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/arquive/i);
  });

  it('formulário tem labels e resumo de erro focável', async () => {
    renderApp({ path: '/admin/produtos/novo' });
    expect(await screen.findByLabelText(/nome/i)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /^publicar$/i }));
    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(alert).toHaveFocus());
  });
});

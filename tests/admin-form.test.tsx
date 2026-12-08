// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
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
  fetchMock.mockImplementation(async () => json({ ok: true, mode: 'demo' }));
});

describe('formulário de produto', () => {
  it('salva rascunho mínimo com POST', async () => {
    renderApp({ path: '/admin/produtos/novo' });

    fireEvent.change(await screen.findByLabelText(/nome/i), {
      target: { value: 'Aula de frações' },
    });
    fireEvent.change(screen.getByLabelText(/matéria/i), { target: { value: 'matematica' } });
    fireEvent.change(screen.getByLabelText(/ano/i), { target: { value: '6ano' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar rascunho/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/products',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body as string)).toMatchObject({
      nome: 'Aula de frações',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
  });

  it('publicar incompleto mostra resumo de erros e não publica', async () => {
    renderApp({ path: '/admin/produtos/novo' });

    fireEvent.click(await screen.findByRole('button', { name: /^publicar$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/preço/i);
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/publicar'),
      expect.anything(),
    );
  });

  it('edição de publicado mostra rótulo que preserva status', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === '/api/admin/products/p1'
        ? json({ ...SEED_RECORDS[0], status: 'publicado' })
        : json({ ok: true, mode: 'demo' }),
    );

    renderApp({ path: '/admin/produtos/p1' });

    expect(
      await screen.findByRole('button', { name: /salvar alterações \(mantém publicado\)/i }),
    ).toBeInTheDocument();
  });

  it('sessão expirada mantém os campos digitados', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === '/api/admin/products'
        ? json({ error: 'não autenticado' }, 401)
        : json({ ok: true, mode: 'demo' }),
    );

    renderApp({ path: '/admin/produtos/novo' });
    fireEvent.change(await screen.findByLabelText(/nome/i), {
      target: { value: 'Não perder' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar rascunho/i }));

    expect(await screen.findByText(/sessão expirada/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/nome/i)).toHaveValue('Não perder');
  });
});

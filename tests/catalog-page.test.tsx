// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SEED_PRODUCTS } from '../shared/catalog/schema';
import { renderApp } from './helpers/render-app';

const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) });
vi.stubGlobal('fetch', fetchMock);

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}
function renderAt(path: string) {
  renderApp({ path });
}

describe('catálogo', () => {
  it('lista os 9 materiais', async () => {
    renderAt('/');
    expect(await screen.findAllByTestId('product-card')).toHaveLength(9);
  });

  it('filtra por matéria ao clicar', async () => {
    renderAt('/');
    await screen.findAllByTestId('product-card');
    fireEvent.click(screen.getByRole('button', { name: 'Matemática' }));
    await waitFor(() => expect(screen.getAllByTestId('product-card')).toHaveLength(2));
  });

  it('respeita filtro vindo da URL', async () => {
    renderAt('/?materia=matematica&ano=medio');
    expect(await screen.findAllByTestId('product-card')).toHaveLength(1);
  });

  it('adicionar ao carrinho no catálogo vai direto ao checkout', async () => {
    localStorage.clear();
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/api/orders')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { productIds?: string[] };
        const products = (body.productIds ?? [])
          .map((id) => SEED_PRODUCTS.find((p) => p.id === id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p));
        return jsonResponse({
          id: 'pedido-teste',
          status: 'pendente',
          totalCents: products.reduce((sum, p) => sum + p.precoCentavos, 0),
          createdAt: '2026-12-12T00:00:00.000Z',
          purchases: products.map((p, index) => ({
            id: `compra-${index}`,
            provider: p.provedor,
            status: 'pendente',
            amountCents: p.precoCentavos,
            title: p.nome,
            checkoutUrl: p.checkoutUrl,
            productId: p.id,
          })),
        });
      }
      return jsonResponse({ ok: true, mode: 'demo' });
    });

    renderAt('/');
    await screen.findAllByTestId('product-card');
    fireEvent.click(
      await screen.findByRole('button', { name: /Adicionar Ebook: Planejamento Semanal/i }),
    );

    expect(await screen.findByText(/Falta pouco para a sua aula/i)).toBeInTheDocument();
    expect(screen.getByText(/Ebook: Planejamento Semanal para Professores/i)).toBeInTheDocument();
  });

  it('com o modo direto desligado, adicionar fica no catálogo (fluxo anterior)', async () => {
    localStorage.clear();
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('/api/site-settings')) {
        return jsonResponse({ catalogAddGoesToCheckout: false });
      }
      return jsonResponse({ ok: true, mode: 'demo' });
    });

    renderAt('/');
    await screen.findAllByTestId('product-card');
    fireEvent.click(
      await screen.findByRole('button', { name: /Adicionar Ebook: Planejamento Semanal/i }),
    );

    expect(await screen.findByRole('link', { name: /No carrinho/i })).toBeInTheDocument();
    expect(screen.queryByText(/Falta pouco para a sua aula/i)).toBeNull();
  });
});

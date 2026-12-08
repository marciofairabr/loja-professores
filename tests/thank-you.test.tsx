// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

const partial = {
  id: 'o1',
  status: 'parcial',
  totalCents: 6980,
  createdAt: '2026-12-07T10:00:00Z',
  purchases: [
    {
      id: 'p1',
      provider: 'kiwify',
      status: 'pago',
      amountCents: 3990,
      title: 'Funções na prática',
      checkoutUrl: 'https://pay.kiwify.com.br/x',
      productId: 'matematica-8ano-funcoes',
    },
    {
      id: 'p2',
      provider: 'hotmart',
      status: 'pendente',
      amountCents: 2990,
      title: 'Redação nota 1000',
      checkoutUrl: 'https://pay.hotmart.com/x',
      productId: 'portugues-9ano-redacao',
    },
  ],
};

const paid = {
  ...partial,
  status: 'pago',
  purchases: partial.purchases.map((p) => ({ ...p, status: 'pago' })),
};

const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/health') return { ok: true, json: async () => ({ ok: true, mode: 'demo' }) };
  if (url === '/api/orders/o1') return { ok: true, json: async () => partial };
  if (url === '/api/orders/o2') return { ok: true, json: async () => paid };
  return { ok: false, json: async () => ({ error: 'not found' }) };
});
vi.stubGlobal('fetch', fetchMock);
beforeEach(() => {
  fetchMock.mockClear();
  localStorage.clear();
});
function renderAt(path: string) {
  renderApp({ path, strict: true });
}

describe('obrigado', () => {
  it('mostra status por compra e continua pendente', async () => {
    renderAt('/obrigado/o1');
    expect(await screen.findByText(/parcial/i)).toBeInTheDocument();
    expect(screen.getByText(/funções na prática/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continuar etapa/i })).toBeInTheDocument();
  });

  it('retoma pelo último pedido quando a URL perde a referência', async () => {
    localStorage.setItem('loja:ultimo-pedido', 'o1');
    renderAt('/obrigado');
    expect(await screen.findByText(/funções na prática/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/orders/o1', expect.anything());
  });

  it('limpa o carrinho quando o pedido está pago', async () => {
    localStorage.setItem(
      'loja:carrinho',
      JSON.stringify({ version: 1, items: [{ productId: 'matematica-8ano-funcoes' }] }),
    );
    renderAt('/obrigado/o2');
    expect(await screen.findByText(/tudo pronto para a sua aula/i)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('loja:carrinho') ?? '{}');
      expect(saved.items).toEqual([]);
    });
  });
});

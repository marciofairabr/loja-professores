// @vitest-environment jsdom
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { CartProvider } from '../src/context/CartContext';

const order = {
  id: 'o1',
  status: 'pendente',
  totalCents: 6980,
  createdAt: '2026-12-07T10:00:00Z',
  purchases: [
    {
      id: 'p1',
      provider: 'kiwify',
      status: 'pendente',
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
const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/health') return { ok: true, json: async () => ({ ok: true, mode: 'demo' }) };
  if (url === '/api/orders') return { ok: true, json: async () => order };
  if (url.includes('/api/demo/')) return { ok: true, json: async () => ({ ...order, status: 'parcial' }) };
  return { ok: false, json: async () => ({ error: 'not found' }) };
});
vi.stubGlobal('fetch', fetchMock);
beforeEach(() => {
  fetchMock.mockClear();
  localStorage.clear();
  localStorage.setItem(
    'loja:carrinho',
    JSON.stringify({
      version: 1,
      items: [{ productId: 'matematica-8ano-funcoes' }, { productId: 'portugues-9ano-redacao' }],
    }),
  );
});
function renderCheckout() {
  render(
    <StrictMode>
      <CartProvider>
        <MemoryRouter initialEntries={['/checkout']}>
          <AppRoutes />
        </MemoryRouter>
      </CartProvider>
    </StrictMode>,
  );
}

describe('checkout', () => {
  it('cria o pedido e mostra as etapas', async () => {
    renderCheckout();
    expect(await screen.findByText(/etapa 1 de 2/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/orders', expect.objectContaining({ method: 'POST' }));
  });

  it('pagamento demo salva o pedido e chama a rota demo', async () => {
    renderCheckout();
    fireEvent.click(await screen.findByRole('button', { name: /pagar etapa 1/i }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/demo/orders/o1/purchases/p1/pay',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(localStorage.getItem('loja:ultimo-pedido')).toBe('o1');
  });
});

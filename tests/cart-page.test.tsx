// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { CartProvider } from '../src/context/CartContext';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    'loja:carrinho',
    JSON.stringify({
      version: 1,
      items: [{ productId: 'matematica-8ano-funcoes' }, { productId: 'portugues-9ano-redacao' }],
    }),
  );
});
function renderCart() {
  render(
    <CartProvider>
      <MemoryRouter initialEntries={['/carrinho']}>
        <AppRoutes />
      </MemoryRouter>
    </CartProvider>,
  );
}

describe('carrinho', () => {
  it('lista itens e total', async () => {
    renderCart();
    expect(await screen.findByText(/funções na prática/i)).toBeInTheDocument();
    expect(screen.getByText(/redação nota 1000/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s69,80/)).toBeInTheDocument();
  });

  it('remove item', async () => {
    renderCart();
    fireEvent.click((await screen.findAllByRole('button', { name: /remover/i }))[0]);
    expect(screen.queryByText(/funções na prática/i)).not.toBeInTheDocument();
  });

  it('mostra estado vazio', async () => {
    localStorage.setItem('loja:carrinho', JSON.stringify({ version: 1, items: [] }));
    renderCart();
    expect(await screen.findByText(/seu carrinho está vazio/i)).toBeInTheDocument();
  });
});

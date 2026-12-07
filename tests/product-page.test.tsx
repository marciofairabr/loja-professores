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
function renderAt(path: string) {
  render(
    <CartProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </CartProvider>,
  );
}
beforeEach(() => localStorage.clear());

describe('página de produto', () => {
  it('mostra nome, preço e o que está incluso', async () => {
    renderAt('/produto/matematica-8ano-funcoes');
    expect(await screen.findByRole('heading', { name: /funções na prática/i })).toBeInTheDocument();
    expect(screen.getByText(/R\$\s39,90/)).toBeInTheDocument();
    expect(screen.getByText(/o que está incluso/i)).toBeInTheDocument();
  });

  it('adiciona ao carrinho', async () => {
    renderAt('/produto/matematica-8ano-funcoes');
    fireEvent.click(await screen.findByRole('button', { name: /adicionar ao carrinho/i }));
    const saved = JSON.parse(localStorage.getItem('loja:carrinho') ?? '{}');
    expect(saved.items).toEqual([{ productId: 'matematica-8ano-funcoes' }]);
  });

  it('slug desconhecido cai em 404', async () => {
    renderAt('/produto/nao-existe');
    expect(await screen.findByText(/página não encontrada/i)).toBeInTheDocument();
  });
});

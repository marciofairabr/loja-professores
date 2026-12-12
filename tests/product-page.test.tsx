// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);
function renderAt(path: string) {
  renderApp({ path });
}
beforeEach(() => localStorage.clear());

describe('página de produto', () => {
  it('mostra nome, preço e o que está incluso', async () => {
    renderAt('/produto/matematica-8ano-funcoes');
    expect(await screen.findByRole('heading', { name: /funções na prática/i })).toBeInTheDocument();
    expect(screen.getByText(/R\$\s39,90/)).toBeInTheDocument();
    expect(screen.getByText(/o que está incluso/i)).toBeInTheDocument();
  });

  it('adiciona ao carrinho e indica que já está no carrinho', async () => {
    renderAt('/produto/matematica-8ano-funcoes');
    fireEvent.click(await screen.findByRole('button', { name: /adicionar ao carrinho/i }));
    const saved = JSON.parse(localStorage.getItem('loja:carrinho') ?? '{}');
    expect(saved.items).toEqual([{ productId: 'matematica-8ano-funcoes' }]);
    expect(screen.getByRole('link', { name: /ir para o carrinho/i })).toHaveAttribute('href', '/carrinho');
  });

  it('slug desconhecido volta ao catálogo com aviso de indisponibilidade', async () => {
    renderAt('/produto/nao-existe');
    expect(await screen.findByText(/não está mais disponível/i)).toBeInTheDocument();
    expect(screen.getAllByTestId('product-card').length).toBeGreaterThan(0);
  });
});

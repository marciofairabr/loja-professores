// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { CartProvider } from '../src/context/CartContext';
import { AppRoutes } from '../src/App';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);

describe('casca', () => {
  it('mostra 404 com link para o catálogo', () => {
    render(
      <CartProvider>
        <MemoryRouter initialEntries={['/nada']}>
          <AppRoutes />
        </MemoryRouter>
      </CartProvider>,
    );
    expect(screen.getByRole('link', { name: /voltar ao catálogo/i })).toHaveAttribute('href', '/');
  });

  it('avisa quando está em demonstração', async () => {
    render(
      <CartProvider>
        <MemoryRouter>
          <AppRoutes />
        </MemoryRouter>
      </CartProvider>,
    );
    expect(await screen.findByText(/ambiente de demonstração/i)).toBeInTheDocument();
  });
});

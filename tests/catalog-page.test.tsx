// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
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

describe('catálogo', () => {
  it('lista os 8 materiais', async () => {
    renderAt('/');
    expect(await screen.findAllByTestId('product-card')).toHaveLength(8);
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
});

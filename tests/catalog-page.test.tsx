// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);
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
});

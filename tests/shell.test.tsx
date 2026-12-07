// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);

describe('casca', () => {
  it('mostra 404 com link para o catálogo', () => {
    renderApp({ path: '/nada' });
    expect(screen.getByRole('link', { name: /voltar ao catálogo/i })).toHaveAttribute('href', '/');
  });

  it('avisa quando está em demonstração', async () => {
    renderApp();
    expect(await screen.findByText(/ambiente de demonstração/i)).toBeInTheDocument();
  });
});

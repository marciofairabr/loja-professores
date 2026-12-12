// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);

describe('casca', () => {
  it('endereço de um segmento desconhecido volta ao catálogo com aviso de indisponibilidade', async () => {
    renderApp({ path: '/nada' });
    expect(await screen.findByText(/não está mais disponível/i)).toBeInTheDocument();
  });

  it('mostra 404 com link para o catálogo em endereços com vários segmentos', async () => {
    renderApp({ path: '/foo/bar' });
    expect(await screen.findByText(/página não encontrada/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar ao catálogo/i })).toHaveAttribute('href', '/');
  });

  it('avisa quando está em demonstração', async () => {
    renderApp();
    expect(await screen.findByText(/ambiente de demonstração/i)).toBeInTheDocument();
  });

  it('exibe links de privacidade e termos de uso no rodapé', () => {
    renderApp();
    expect(screen.getByRole('link', { name: /termos de privacidade/i })).toHaveAttribute('href', '/privacidade');
    expect(screen.getByRole('link', { name: /termos de uso/i })).toHaveAttribute('href', '/termos-de-uso');
  });

  it('renderiza as páginas de termos de privacidade e termos de uso', () => {
    renderApp({ path: '/privacidade' });
    expect(screen.getByRole('heading', { name: /termos de privacidade/i })).toBeInTheDocument();

    renderApp({ path: '/termos-de-uso' });
    expect(screen.getByRole('heading', { name: /termos de uso/i })).toBeInTheDocument();
  });
});

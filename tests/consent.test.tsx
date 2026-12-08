// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from '../src/lib/consent';
import { renderApp } from './helpers/render-app';

vi.stubGlobal(
  'fetch',
  vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) }),
);

beforeEach(() => {
  localStorage.clear();
});

function storedConsent() {
  const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

const banner = () => screen.queryByRole('region', { name: /consentimento de cookies/i });

describe('consentimento de cookies', () => {
  it('mostra o banner na primeira visita e salva o aceite total', async () => {
    renderApp();

    expect(banner()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /aceitar todos/i }));

    await waitFor(() => expect(banner()).not.toBeInTheDocument());
    expect(storedConsent()).toMatchObject({
      versao: CONSENT_VERSION,
      analise: true,
      marketing: true,
    });
  });

  it('recusa os opcionais e mantém apenas os essenciais', async () => {
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: /recusar opcionais/i }));

    await waitFor(() => expect(banner()).not.toBeInTheDocument());
    expect(storedConsent()).toMatchObject({ analise: false, marketing: false });
  });

  it('permite escolher categorias no painel de preferências', async () => {
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: /^preferências$/i }));
    expect(
      screen.getByRole('dialog', { name: /preferências de cookies/i }),
    ).toBeInTheDocument();

    const analise = screen.getByLabelText(/análise/i);
    expect(analise).not.toBeChecked();
    fireEvent.click(analise);
    fireEvent.click(screen.getByRole('button', { name: /salvar preferências/i }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /preferências de cookies/i })).not.toBeInTheDocument(),
    );
    expect(storedConsent()).toMatchObject({ analise: true, marketing: false });

    fireEvent.click(screen.getByRole('button', { name: /preferências de cookies/i }));
    expect(screen.getByLabelText(/análise/i)).toBeChecked();
  });

  it('não mostra o banner quando já existe consentimento salvo', () => {
    localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        versao: CONSENT_VERSION,
        data: new Date().toISOString(),
        analise: false,
        marketing: false,
      }),
    );

    renderApp();

    expect(banner()).not.toBeInTheDocument();
  });

  it('revoga o consentimento e volta a exibir o banner', async () => {
    localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        versao: CONSENT_VERSION,
        data: new Date().toISOString(),
        analise: true,
        marketing: false,
      }),
    );
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: /preferências de cookies/i }));
    fireEvent.click(screen.getByRole('button', { name: /revogar consentimento/i }));

    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
    expect(await screen.findByRole('region', { name: /consentimento de cookies/i })).toBeInTheDocument();
  });

  it('explica o consentimento na página de privacidade', () => {
    renderApp({ path: '/privacidade' });

    expect(
      screen.getByRole('heading', { name: /consentimento de cookies/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /abrir preferências de cookies/i }),
    ).toBeInTheDocument();
  });
});

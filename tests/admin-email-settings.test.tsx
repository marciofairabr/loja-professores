// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminEmailSettingsPage } from '../src/pages/admin/AdminEmailSettingsPage';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

const VIEW = {
  smtpHost: 'smtp.exemplo.com',
  smtpPort: 465,
  smtpUser: 'loja@exemplo.com',
  smtpFrom: 'no-reply@exemplo.com',
  hasPassword: true,
};

let putBodies: unknown[] = [];

beforeEach(() => {
  putBodies = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.includes('/api/admin/email-settings')) {
      if ((init?.method ?? 'GET').toUpperCase() === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        putBodies.push(body);
        return jsonResponse({ ...VIEW, ...body, hasPassword: true, smtpPassword: undefined });
      }
      return jsonResponse(VIEW);
    }
    return jsonResponse({ ok: true, mode: 'demo' });
  });
});

describe('página de configurações de e-mail do admin', () => {
  it('carrega os valores atuais do servidor', async () => {
    render(<AdminEmailSettingsPage />);

    expect(await screen.findByDisplayValue('smtp.exemplo.com')).toBeInTheDocument();
    expect(screen.getByLabelText('Usuário SMTP')).toHaveValue('loja@exemplo.com');
    expect(screen.getByLabelText(/Senha SMTP/)).toHaveValue('');
  });

  it('salva enviando a senha em branco para manter a atual', async () => {
    render(<AdminEmailSettingsPage />);
    await screen.findByDisplayValue('smtp.exemplo.com');

    fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/salvas com sucesso/i);
    await waitFor(() => expect(putBodies).toHaveLength(1));
    expect(putBodies[0]).toMatchObject({
      smtpHost: 'smtp.exemplo.com',
      smtpPort: 465,
      smtpPassword: '',
    });
  });
});

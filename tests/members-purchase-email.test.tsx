// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

type PurchaseEmailResponse =
  | { status: 200; body: { email: string; firstAccess: boolean } }
  | { status: 404; body: { error: string } };

let purchaseEmailResponse: PurchaseEmailResponse = {
  status: 200,
  body: { email: 'comprador@exemplo.com', firstAccess: true },
};

const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/health') return { ok: true, json: async () => ({ ok: true, mode: 'demo' }) };
  if (url === '/api/members/library') {
    return { ok: false, status: 401, json: async () => ({ error: 'não autorizado' }) };
  }
  if (url.startsWith('/api/members/purchase-email')) {
    return {
      ok: purchaseEmailResponse.status === 200,
      status: purchaseEmailResponse.status,
      json: async () => purchaseEmailResponse.body,
    };
  }
  return { ok: false, json: async () => ({ error: 'not found' }) };
});
vi.stubGlobal('fetch', fetchMock);

beforeEach(() => {
  fetchMock.mockClear();
  localStorage.clear();
  purchaseEmailResponse = {
    status: 200,
    body: { email: 'comprador@exemplo.com', firstAccess: true },
  };
});

function renderMembers() {
  renderApp({ path: '/membros?ativar=1&pedido=PEDIDO1' });
}

describe('MembersPage purchase-email prefill', () => {
  it('preenche o e-mail da compra e mostra a dica quando firstAccess é true', async () => {
    renderMembers();

    const emailInput = await screen.findByDisplayValue('comprador@exemplo.com', undefined, {
      timeout: 3000,
    });
    expect(emailInput).toBeInTheDocument();
    expect(screen.getByLabelText(/E-mail da compra/)).toHaveValue('comprador@exemplo.com');
    expect(
      screen.getByText('E-mail da compra localizado a partir do código do pedido.'),
    ).toBeInTheDocument();
  });

  it('troca para o modo Entrar com aviso quando o acesso já foi ativado', async () => {
    purchaseEmailResponse = {
      status: 200,
      body: { email: 'comprador@exemplo.com', firstAccess: false },
    };

    renderMembers();

    expect(
      await screen.findByRole('button', { name: 'Entrar na área de membros' }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Este acesso já foi ativado. Entre com a sua senha.'),
    ).toBeInTheDocument();
    expect(await screen.findByDisplayValue('comprador@exemplo.com')).toHaveValue(
      'comprador@exemplo.com',
    );
  });

  it('falha na consulta mantém o formulário manual silenciosamente', async () => {
    purchaseEmailResponse = {
      status: 404,
      body: { error: 'pedido não encontrado para ativação' },
    };

    renderMembers();

    const emailInput = await screen.findByLabelText(/E-mail da compra/, undefined, {
      timeout: 3000,
    });
    // Espera a consulta acontecer (debounce) para afirmar o silêncio depois dela.
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/members/purchase-email'),
        expect.anything(),
      ),
    );
    expect(emailInput).toHaveValue('');
    expect(emailInput).not.toBeDisabled();
    expect(screen.queryByText(/pedido não encontrado/)).toBeNull();
    expect(
      screen.queryByText('E-mail da compra localizado a partir do código do pedido.'),
    ).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEED_RECORDS } from '../shared/catalog/schema';
import { renderApp } from './helpers/render-app';

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) =>
    url === '/api/admin/products/p1'
      ? json(SEED_RECORDS[0])
      : json({ ok: true, mode: 'demo' }),
  );
});

describe('abas de mídia do formulário', () => {
  it('sobe capa e grava a URL no formulário', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/products/p1') return json(SEED_RECORDS[0]);
      if (url === '/api/admin/uploads?kind=capas') {
        return json({
          path: '/uploads/capas/x.png',
          url: '/uploads/capas/x.png',
          bytes: 10,
          mime: 'image/png',
        });
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin/produtos/p1' });
    fireEvent.click(await screen.findByRole('tab', { name: /imagens/i }));

    const file = new File([new Uint8Array([1, 2, 3])], 'capa.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(/enviar capa/i), { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByRole('img', { name: /capa/i })).toHaveAttribute(
        'src',
        '/uploads/capas/x.png',
      ),
    );
  });

  it('envia vários PDFs e lista os arquivos do material', async () => {
    let uploads = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/products/p1') {
        return json({ ...SEED_RECORDS[0], arquivoConteudo: null, arquivosConteudo: [] });
      }
      if (url === '/api/admin/uploads?kind=pdfs') {
        uploads += 1;
        return json({
          path: `uploads/pdfs/${uploads}.pdf`,
          url: null,
          bytes: 10,
          mime: 'application/pdf',
          name: `material-${uploads}.pdf`,
        });
      }
      return json({ ok: true, mode: 'demo' });
    });

    renderApp({ path: '/admin/produtos/p1' });
    fireEvent.click(await screen.findByRole('tab', { name: /conteúdo/i }));

    const files = [
      new File(['%PDF-1.4'], 'material-1.pdf', { type: 'application/pdf' }),
      new File(['%PDF-1.4'], 'material-2.pdf', { type: 'application/pdf' }),
    ];
    fireEvent.change(screen.getByLabelText(/enviar pdfs do material/i), {
      target: { files },
    });

    expect(await screen.findByText('material-1.pdf')).toBeInTheDocument();
    expect(await screen.findByText('material-2.pdf')).toBeInTheDocument();
    expect(screen.getByText(/2 arquivo\(s\) no material/i)).toBeInTheDocument();
    expect(uploads).toBe(2);
  });

  it('avisa quando usa o PDF completo na prévia', async () => {    renderApp({ path: '/admin/produtos/p1' });
    fireEvent.click(await screen.findByRole('tab', { name: /conteúdo/i }));
    fireEvent.click(screen.getByLabelText(/usar o pdf completo na prévia/i));

    expect(screen.getByText(/ficará acessível a quem abrir a prévia/i)).toBeInTheDocument();
  });

  it('prévia mostra o resumo digitado', async () => {
    renderApp({ path: '/admin/produtos/p1' });
    fireEvent.change(await screen.findByLabelText(/resumo/i), {
      target: { value: 'Resumo novo' },
    });
    fireEvent.click(screen.getByRole('tab', { name: /prévia/i }));

    expect(screen.getByText('Resumo novo')).toBeInTheDocument();
  });
});

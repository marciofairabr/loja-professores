// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemberDownloadDialog } from '../src/components/MemberDownloadDialog';
import type { LibraryProduct } from '../src/lib/api';

const product: LibraryProduct = {
  id: 'p1',
  slug: 'plano-de-aula',
  nome: 'Plano de aula',
  descricao: 'Material de teste',
  imagem: '/covers/a.png',
  materia: 'matematica',
  anoEscolar: '8ano',
  tipo: 'material',
  formatoConteudo: 'PDF',
  temArquivo: true,
};

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function fileResponse() {
  return { ok: true, status: 200, blob: async () => new Blob(['%PDF-1.4']) };
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    if (url === '/api/members/content/p1') {
      return json({
        productId: 'p1',
        nome: 'Plano de aula',
        formato: 'PDF',
        arquivos: [
          {
            nome: 'Plano A.pdf',
            tamanho: 2048,
            downloadUrl: '/api/members/download/p1/0',
          },
          {
            nome: 'Plano B.pdf',
            tamanho: 512,
            downloadUrl: '/api/members/download/p1/1',
          },
        ],
      });
    }
    return fileResponse();
  });
});

afterEach(() => {
  delete (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker;
  delete (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker;
});

describe('tela de downloads do membro', () => {
  it('lista os arquivos com tamanho e botões de download', async () => {
    render(<MemberDownloadDialog product={product} onClose={() => {}} />);

    expect(await screen.findByText('Plano A.pdf')).toBeInTheDocument();
    expect(screen.getByText('Plano B.pdf')).toBeInTheDocument();
    expect(screen.getByText('2 KB')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^baixar$/i })).toHaveLength(2);
  });

  it('pede uma pasta e salva todos os arquivos nela', async () => {
    const written = new Map<string, Blob>();
    const directory = {
      getFileHandle: async (name: string) => ({
        createWritable: async () => ({
          write: async (blob: Blob) => {
            written.set(name, blob);
          },
          close: async () => {},
        }),
      }),
    };
    (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker = vi.fn(
      async () => directory,
    );

    render(<MemberDownloadDialog product={product} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /escolher pasta e salvar/i }));

    await waitFor(() => expect(written.size).toBe(2));
    expect(written.has('Plano A.pdf')).toBe(true);
    expect(written.has('Plano B.pdf')).toBe(true);
    expect(await screen.findByRole('status')).toHaveTextContent(/2 arquivo\(s\) salvos/i);
  });

  it('usa o ZIP quando o navegador não oferece pasta', async () => {
    render(<MemberDownloadDialog product={product} onClose={() => {}} />);

    expect(await screen.findByRole('button', { name: /baixar todos \(\.zip\)/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /escolher pasta/i })).toBeNull();
    expect(screen.getByText(/não oferece seleção de pasta/i)).toBeInTheDocument();
  });

  it('mostra erro quando não consegue carregar a lista', async () => {
    fetchMock.mockImplementation(async () => json({ error: 'sem acesso' }, 403));

    render(<MemberDownloadDialog product={product} onClose={() => {}} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('sem acesso');
  });
});

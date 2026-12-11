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
  return {
    ok: true,
    status: 200,
    blob: async () => ({
      arrayBuffer: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]).buffer,
    }),
  };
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
            tipo: 'pdf',
            mime: 'application/pdf',
            viewUrl: '/api/members/view/p1/0',
            downloadUrl: '/api/members/download/p1/0',
          },
          {
            nome: 'Plano B.pdf',
            tamanho: 512,
            tipo: 'pdf',
            mime: 'application/pdf',
            viewUrl: '/api/members/view/p1/1',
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
    expect(screen.getByText(/2 KB/)).toBeInTheDocument();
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

  it('cai no ZIP quando o navegador bloqueia a escrita na pasta', async () => {
    const directory = {
      getFileHandle: async () => ({
        createWritable: async () => {
          throw new DOMException(
            'The request is not allowed by the user agent or the platform in the current context.',
            'NotAllowedError',
          );
        },
      }),
    };
    (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker = vi.fn(
      async () => directory,
    );

    const createObjectURL = vi.fn(() => 'blob:zip');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<MemberDownloadDialog product={product} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /escolher pasta e salvar/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/baixamos um zip/i);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(click).toHaveBeenCalled();

    click.mockRestore();
  });

  it('cai no download direto quando o seletor de ZIP é bloqueado', async () => {
    (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker = vi.fn(async () => {
      throw new DOMException('blocked', 'NotAllowedError');
    });

    const createObjectURL = vi.fn(() => 'blob:zip');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<MemberDownloadDialog product={product} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /baixar todos \(\.zip\)/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/download do zip iniciado/i);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(click).toHaveBeenCalled();

    click.mockRestore();
  });

  it('usa o ZIP quando o navegador não oferece pasta', async () => {
    render(<MemberDownloadDialog product={product} onClose={() => {}} />);

    expect(await screen.findByRole('button', { name: /baixar todos \(\.zip\)/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /escolher pasta/i })).toBeNull();
    expect(screen.getByText(/não oferece seleção de pasta/i)).toBeInTheDocument();
  });

  it('abre o visualizador de PDF ao clicar em Visualizar', async () => {
    render(<MemberDownloadDialog product={product} onClose={() => {}} />);

    const [viewButton] = await screen.findAllByRole('button', { name: /^visualizar$/i });
    fireEvent.click(viewButton);

    const viewer = await screen.findByRole('dialog', { name: 'Plano A.pdf' });
    expect(viewer).toBeInTheDocument();
    const frame = viewer.querySelector('iframe');
    expect(frame).not.toBeNull();
    expect(frame).toHaveAttribute('src', '/api/members/view/p1/0');
  });

  it('mostra erro quando não consegue carregar a lista', async () => {
    fetchMock.mockImplementation(async () => json({ error: 'sem acesso' }, 403));

    render(<MemberDownloadDialog product={product} onClose={() => {}} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('sem acesso');
  });
});

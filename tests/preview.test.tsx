// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from './helpers/render-app';

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 3,
      getPage: async () => ({
        getViewport: () => ({ width: 100, height: 100 }),
        render: () => ({ promise: Promise.resolve() }),
      }),
    }),
  }),
}));

const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/products/matematica-8ano-funcoes/preview') {
    return {
      ok: true,
      json: async () => ({
        resumo: 'Uma amostra do material.',
        imagens: ['/uploads/galeria/a.png'],
        pdf: { url: '/api/products/p1/preview.pdf?t=ok', paginas: 2 },
      }),
    };
  }
  return { ok: true, json: async () => ({ ok: true, mode: 'demo' }) };
});

vi.stubGlobal('fetch', fetchMock);

describe('prévia na página do produto', () => {
  it('mostra resumo, galeria e páginas do pdf', async () => {
    renderApp({ path: '/produto/matematica-8ano-funcoes' });

    expect(await screen.findByText('Uma amostra do material.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /amostra 1/i })).toBeInTheDocument();
    expect(await screen.findByText(/página 1 de 2/i)).toBeInTheDocument();
  });

  it('não renderiza a seção quando a prévia está vazia', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, mode: 'demo' }) })),
    );
    renderApp({ path: '/produto/matematica-8ano-funcoes' });
    expect(await screen.findByRole('heading', { name: /funções na prática/i })).toBeInTheDocument();
    expect(screen.queryByText(/prévia do material/i)).not.toBeInTheDocument();
  });
});

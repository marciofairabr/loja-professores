// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '../shared/catalog/schema';
import { CartPage } from '../src/pages/CartPage';

const hoisted = vi.hoisted(() => ({
  addMock: vi.fn(),
  products: [] as Product[],
  items: [] as Product[],
}));

vi.mock('../src/context/CartContext', () => ({
  useCart: () => ({
    items: hoisted.items,
    state: { version: 1 as const, items: hoisted.items.map((p) => ({ productId: p.id })) },
    count: hoisted.items.length,
    subtotalCents: hoisted.items.reduce((sum, p) => sum + p.precoCentavos, 0),
    add: hoisted.addMock,
    remove: vi.fn(),
    clear: vi.fn(),
  }),
}));

vi.mock('../src/context/CatalogContext', () => ({
  useCatalog: () => ({
    products: hoisted.products,
    status: 'pronto' as const,
    error: null,
    reload: vi.fn(),
  }),
}));

function makeProduct(overrides: Partial<Product> & { id: string }): Product {
  const { id, ...rest } = overrides;
  return {
    id,
    slug: 'produto-base',
    nome: 'Produto base',
    materia: 'matematica',
    anoEscolar: '6ano',
    descricao: '',
    resumo: '',
    inclui: [],
    precoCentavos: 1990,
    provedor: 'kiwify',
    plataformaProdutoId: '',
    checkoutUrl: '',
    imagem: '',
    nota: 0,
    avaliacoes: 0,
    tipo: 'material',
    paginasPreview: 3,
    previaArquivoCompleto: false,
    imagensPreview: [],
    status: 'publicado',
    modoLiberacao: 'apos_7_dias',
    upsellProductId: '',
    downsellProductId: '',
    temArquivo: false,
    temPreviewPdf: false,
    ...rest,
  };
}

const downsell = makeProduct({
  id: 'downsell-1',
  slug: 'produto-downsell',
  nome: 'Produto Downsell',
  precoCentavos: 990,
});
const upsell = makeProduct({
  id: 'upsell-1',
  slug: 'produto-upsell',
  nome: 'Produto Upsell',
  precoCentavos: 2990,
});
const source = makeProduct({
  id: 'source-1',
  slug: 'produto-principal',
  nome: 'Produto Principal',
  upsellProductId: upsell.id,
  downsellProductId: downsell.id,
});

function renderCart() {
  return render(
    <MemoryRouter>
      <CartPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  hoisted.addMock.mockClear();
  hoisted.products = [source, upsell, downsell];
  hoisted.items = [source];
});

describe('ofertas no carrinho', () => {
  it('mostra upsell, recusa revela downsell e Adicionar chama add com downsell', () => {
    renderCart();

    expect(screen.getByText('Complete sua compra')).toBeInTheDocument();
    expect(screen.getByText(upsell.nome)).toBeInTheDocument();
    expect(screen.queryByText(downsell.nome)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /não.*obrigado/i }));

    expect(screen.getByText(downsell.nome)).toBeInTheDocument();
    expect(screen.queryByText(upsell.nome)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Adicionar ${downsell.nome}` }));
    expect(hoisted.addMock).toHaveBeenCalledWith(downsell.id);
  });

  it('Adicionar no upsell chama add com upsell', () => {
    renderCart();

    expect(screen.getByText(upsell.nome)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Adicionar ${upsell.nome}` }));
    expect(hoisted.addMock).toHaveBeenCalledWith(upsell.id);
  });
});

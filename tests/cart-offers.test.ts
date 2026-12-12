import { describe, expect, it } from 'vitest';
import type { Product } from '../shared/catalog/schema';
import { resolveCartOffers } from '../src/lib/checkout';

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

function byIdOf(...products: Product[]): Map<string, Product> {
  return new Map(products.map((product) => [product.id, product]));
}

describe('resolveCartOffers', () => {
  it('(a) resolve upsell presente no catálogo, com downsell válido', () => {
    const downsell = makeProduct({ id: 'down-1', slug: 'down-1', nome: 'Oferta econômica' });
    const upsell = makeProduct({ id: 'up-1', slug: 'up-1', nome: 'Oferta premium' });
    const source = makeProduct({
      id: 'p1',
      slug: 'p1',
      nome: 'Produto principal',
      upsellProductId: 'up-1',
      downsellProductId: 'down-1',
    });

    const offers = resolveCartOffers([source], byIdOf(source, upsell, downsell));

    expect(offers).toHaveLength(1);
    expect(offers[0].source).toBe(source);
    expect(offers[0].upsell).toBe(upsell);
    expect(offers[0].downsell).toBe(downsell);
  });

  it('(b) não oferece upsell que já está no carrinho', () => {
    const upsell = makeProduct({ id: 'up-1', slug: 'up-1' });
    const source = makeProduct({
      id: 'p1',
      slug: 'p1',
      upsellProductId: 'up-1',
    });

    const offers = resolveCartOffers([source, upsell], byIdOf(source, upsell));

    expect(offers).toEqual([]);
  });

  it('(c) ignora upsell inexistente no catálogo sem lançar erro', () => {
    const source = makeProduct({
      id: 'p1',
      slug: 'p1',
      upsellProductId: 'up-inexistente',
    });

    let offers: ReturnType<typeof resolveCartOffers> | undefined;
    expect(() => {
      offers = resolveCartOffers([source], byIdOf(source));
    }).not.toThrow();
    expect(offers).toEqual([]);
  });

  it('(d) deduplica o mesmo upsell vinculado a dois itens do carrinho', () => {
    const upsell = makeProduct({ id: 'up-1', slug: 'up-1' });
    const first = makeProduct({ id: 'p1', slug: 'p1', upsellProductId: 'up-1' });
    const second = makeProduct({ id: 'p2', slug: 'p2', upsellProductId: 'up-1' });

    const offers = resolveCartOffers([first, second], byIdOf(first, second, upsell));

    expect(offers).toHaveLength(1);
    expect(offers[0].source).toBe(first);
    expect(offers[0].upsell).toBe(upsell);
  });

  it('(e) vínculo circular A→B e B→A com ambos no carrinho não gera ofertas', () => {
    const a = makeProduct({ id: 'a', slug: 'a', upsellProductId: 'b' });
    const b = makeProduct({ id: 'b', slug: 'b', upsellProductId: 'a' });

    const offers = resolveCartOffers([a, b], byIdOf(a, b));

    expect(offers).toEqual([]);
  });

  it('(f) downsell válido é resolvido na oferta', () => {
    const downsell = makeProduct({ id: 'down-1', slug: 'down-1' });
    const upsell = makeProduct({ id: 'up-1', slug: 'up-1' });
    const source = makeProduct({
      id: 'p1',
      slug: 'p1',
      upsellProductId: 'up-1',
      downsellProductId: 'down-1',
    });

    const offers = resolveCartOffers([source], byIdOf(source, upsell, downsell));

    expect(offers).toHaveLength(1);
    expect(offers[0].downsell).toBe(downsell);
  });

  it('(f) downsell inexistente no catálogo resulta em null', () => {
    const upsell = makeProduct({ id: 'up-1', slug: 'up-1' });
    const source = makeProduct({
      id: 'p1',
      slug: 'p1',
      upsellProductId: 'up-1',
      downsellProductId: 'down-inexistente',
    });

    const offers = resolveCartOffers([source], byIdOf(source, upsell));

    expect(offers).toHaveLength(1);
    expect(offers[0].upsell).toBe(upsell);
    expect(offers[0].downsell).toBeNull();
  });

  it('(f) downsell que já está no carrinho resulta em null', () => {
    const downsell = makeProduct({ id: 'down-1', slug: 'down-1' });
    const upsell = makeProduct({ id: 'up-1', slug: 'up-1' });
    const source = makeProduct({
      id: 'p1',
      slug: 'p1',
      upsellProductId: 'up-1',
      downsellProductId: 'down-1',
    });

    const offers = resolveCartOffers([source, downsell], byIdOf(source, upsell, downsell));

    expect(offers).toHaveLength(1);
    expect(offers[0].upsell).toBe(upsell);
    expect(offers[0].downsell).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { SEED_PRODUCTS } from '../shared/catalog/schema';
import { appendRefs, buildCheckoutSteps, groupByProvider } from '../src/lib/checkout';

const cart = {
  version: 1 as const,
  items: [
    { productId: 'matematica-8ano-funcoes' },
    { productId: 'portugues-9ano-redacao' },
    { productId: 'ciencias-7ano-ecossistemas' },
  ],
};

describe('buildCheckoutSteps', () => {
  it('agrupa por provedor preservando a ordem', () => {
    expect(buildCheckoutSteps(cart, SEED_PRODUCTS).map((s) => s.productId)).toEqual([
      'matematica-8ano-funcoes',
      'ciencias-7ano-ecossistemas',
      'portugues-9ano-redacao',
    ]);
  });

  it('usa preço do catálogo', () => {
    expect(buildCheckoutSteps(cart, SEED_PRODUCTS)[0].amountCents).toBe(3990);
  });

  it('soma subtotais por provedor', () => {
    expect(groupByProvider(buildCheckoutSteps(cart, SEED_PRODUCTS))).toEqual([
      { provider: 'kiwify', count: 2, subtotalCents: 7480 },
      { provider: 'hotmart', count: 1, subtotalCents: 2990 },
    ]);
  });
});

describe('appendRefs', () => {
  it('acrescenta a referência preservando a query existente', () => {
    expect(appendRefs('https://pay.kiwify.com.br/x?a=1', 'ref', 'ped-1.com-2')).toBe(
      'https://pay.kiwify.com.br/x?a=1&ref=ped-1.com-2',
    );
  });

  it('não altera quando não há parâmetro configurado', () => {
    expect(appendRefs('https://pay.kiwify.com.br/x', undefined, 'x')).toBe('https://pay.kiwify.com.br/x');
  });
});

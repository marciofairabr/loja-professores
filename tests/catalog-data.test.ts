import { describe, expect, it } from 'vitest';
import { PRODUCTS, parseProducts } from '../shared/catalog/schema';

describe('catálogo', () => {
  it('tem 8 produtos com ids e slugs únicos', () => {
    expect(PRODUCTS).toHaveLength(8);
    expect(new Set(PRODUCTS.map((p) => p.id)).size).toBe(8);
    expect(new Set(PRODUCTS.map((p) => p.slug)).size).toBe(8);
  });

  it('cobre os dois provedores', () => {
    expect(new Set(PRODUCTS.map((p) => p.provedor))).toEqual(new Set(['kiwify', 'hotmart']));
  });

  it('rejeita preço inválido', () => {
    const bad = [{ ...PRODUCTS[0], precoCentavos: -1 }];
    expect(() => parseProducts(bad)).toThrow();
  });
});

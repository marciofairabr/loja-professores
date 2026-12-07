import { describe, expect, it } from 'vitest';
import { PRODUCTS, parseProducts } from '../shared/catalog/schema';

describe('catálogo', () => {
  it('tem 9 produtos com ids e slugs únicos', () => {
    expect(PRODUCTS).toHaveLength(9);
    expect(new Set(PRODUCTS.map((p) => p.id)).size).toBe(9);
    expect(new Set(PRODUCTS.map((p) => p.slug)).size).toBe(9);
  });

  it('não tem texto com encoding quebrado', () => {
    const text = PRODUCTS.flatMap((p) => [p.nome, p.descricao, p.bncc ?? '', ...p.inclui]).join(' ');
    expect(text).not.toMatch(/Ã|Â|â€/);
  });

  it('cobre os dois provedores', () => {
    expect(new Set(PRODUCTS.map((p) => p.provedor))).toEqual(new Set(['kiwify', 'hotmart']));
  });

  it('rejeita preço inválido', () => {
    const bad = [{ ...PRODUCTS[0], precoCentavos: -1 }];
    expect(() => parseProducts(bad)).toThrow();
  });
});

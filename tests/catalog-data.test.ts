import { describe, expect, it } from 'vitest';
import { SEED_PRODUCTS, parseProducts } from '../shared/catalog/schema';

describe('catálogo', () => {
  it('tem 9 produtos com ids e slugs únicos', () => {
    expect(SEED_PRODUCTS).toHaveLength(9);
    expect(new Set(SEED_PRODUCTS.map((p) => p.id)).size).toBe(9);
    expect(new Set(SEED_PRODUCTS.map((p) => p.slug)).size).toBe(9);
  });

  it('não tem texto com encoding quebrado', () => {
    const text = SEED_PRODUCTS.flatMap((p) => [p.nome, p.descricao, p.bncc ?? '', ...p.inclui]).join(' ');
    expect(text).not.toMatch(/Ã|Â|â€|\uFFFD|[\u0000-\u001F]/);
  });

  it('cobre os dois provedores', () => {
    expect(new Set(SEED_PRODUCTS.map((p) => p.provedor))).toEqual(new Set(['kiwify', 'hotmart']));
  });

  it('rejeita preço inválido', () => {
    const bad = [{ ...SEED_PRODUCTS[0], precoCentavos: -1 }];
    expect(() => parseProducts(bad)).toThrow();
  });
});

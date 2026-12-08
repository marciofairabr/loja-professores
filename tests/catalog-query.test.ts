import { describe, expect, it } from 'vitest';
import { SEED_PRODUCTS } from '../shared/catalog/schema';
import { filterProducts, sortProducts } from '../src/lib/catalog';

describe('consultas de catálogo', () => {
  it('filtra por matéria', () => {
    expect(filterProducts(SEED_PRODUCTS, { materia: 'matematica' })).toHaveLength(2);
  });

  it('filtra por ano', () => {
    expect(filterProducts(SEED_PRODUCTS, { ano: '7ano' })).toHaveLength(2);
  });

  it('busca sem acento e sem caixa', () => {
    expect(filterProducts(SEED_PRODUCTS, { q: 'TRIGONO' })).toHaveLength(1);
    expect(filterProducts(SEED_PRODUCTS, { q: 'redacao' })).toHaveLength(1);
    expect(filterProducts(SEED_PRODUCTS, { q: 'EF08MA04' })).toHaveLength(1);
  });

  it('combina filtros', () => {
    expect(filterProducts(SEED_PRODUCTS, { materia: 'portugues', ano: '7ano' })).toHaveLength(1);
  });

  it('ordena por preço', () => {
    expect(sortProducts(SEED_PRODUCTS, 'preco-asc')[0].precoCentavos).toBe(2790);
    expect(sortProducts(SEED_PRODUCTS, 'preco-desc')[0].precoCentavos).toBe(4290);
  });
});

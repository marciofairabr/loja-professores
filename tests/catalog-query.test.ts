import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '../shared/catalog/schema';
import { filterProducts, sortProducts } from '../src/lib/catalog';

describe('consultas de catálogo', () => {
  it('filtra por matéria', () => {
    expect(filterProducts(PRODUCTS, { materia: 'matematica' })).toHaveLength(2);
  });

  it('filtra por ano', () => {
    expect(filterProducts(PRODUCTS, { ano: '7ano' })).toHaveLength(2);
  });

  it('busca sem acento e sem caixa', () => {
    expect(filterProducts(PRODUCTS, { q: 'TRIGONO' })).toHaveLength(1);
    expect(filterProducts(PRODUCTS, { q: 'redacao' })).toHaveLength(1);
  });

  it('combina filtros', () => {
    expect(filterProducts(PRODUCTS, { materia: 'portugues', ano: '7ano' })).toHaveLength(1);
  });

  it('ordena por preço', () => {
    expect(sortProducts(PRODUCTS, 'preco-asc')[0].precoCentavos).toBe(2790);
    expect(sortProducts(PRODUCTS, 'preco-desc')[0].precoCentavos).toBe(4290);
  });
});

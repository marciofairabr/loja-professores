import { describe, expect, it } from 'vitest';
import { SEED_PRODUCTS } from '../shared/catalog/schema';
import { cartReducer, cartSubtotalCents, initialCart, loadCart, saveCart } from '../src/lib/cart';

const ids = new Set(SEED_PRODUCTS.map((p) => p.id));

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe('cartReducer', () => {
  it('adiciona sem duplicar', () => {
    let s = cartReducer(initialCart, { type: 'add', productId: 'matematica-8ano-funcoes' });
    s = cartReducer(s, { type: 'add', productId: 'matematica-8ano-funcoes' });
    expect(s.items).toHaveLength(1);
  });

  it('remove e limpa', () => {
    const s = cartReducer(initialCart, { type: 'add', productId: 'matematica-8ano-funcoes' });
    expect(cartReducer(s, { type: 'remove', productId: 'matematica-8ano-funcoes' }).items).toEqual([]);
    expect(cartReducer(s, { type: 'clear' }).items).toEqual([]);
  });

  it('prune remove ids desconhecidos', () => {
    const s = { version: 1 as const, items: [{ productId: 'a' }, { productId: 'b' }] };
    expect(cartReducer(s, { type: 'prune', knownIds: new Set(['a']) }).items).toEqual([
      { productId: 'a' },
    ]);
  });

  it('soma subtotal', () => {
    const s = cartReducer(initialCart, { type: 'add', productId: 'matematica-8ano-funcoes' });
    expect(cartSubtotalCents(s, SEED_PRODUCTS)).toBe(3990);
  });
});

describe('loadCart', () => {
  it('ignora produto que saiu do catálogo', () => {
    const st = memoryStorage();
    saveCart(st, { version: 1, items: [{ productId: 'matematica-8ano-funcoes' }, { productId: 'sumiu' }] });
    expect(loadCart(st, ids).items).toEqual([{ productId: 'matematica-8ano-funcoes' }]);
  });

  it('tolera JSON corrompido e versão antiga', () => {
    const st = memoryStorage();
    st.setItem('loja:carrinho', '{oops');
    expect(loadCart(st, ids)).toEqual(initialCart);
    st.setItem('loja:carrinho', JSON.stringify({ version: 99, items: [{ productId: 'matematica-8ano-funcoes' }] }));
    expect(loadCart(st, ids)).toEqual(initialCart);
  });
});

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import type { ReactNode } from 'react';
import type { Product } from '../../shared/catalog/schema';
import {
  cartReducer,
  cartSubtotalCents,
  initialCart,
  loadCart,
  saveCart,
  type CartState,
} from '../lib/cart';
import { useCatalog } from './CatalogContext';

interface CartContextValue {
  state: CartState;
  items: Product[];
  count: number;
  subtotalCents: number;
  add: (productId: string) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, status } = useCatalog();
  const byId = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  const [state, dispatch] = useReducer(cartReducer, initialCart, (base) => {
    try {
      return loadCart(window.localStorage);
    } catch {
      return base;
    }
  });

  useEffect(() => {
    if (status !== 'pronto') return;
    dispatch({ type: 'prune', knownIds: new Set(byId.keys()) });
  }, [status, byId]);

  useEffect(() => {
    try {
      saveCart(window.localStorage, state);
    } catch {
      // armazenamento indisponível: carrinho segue só em memória
    }
  }, [state]);

  const add = useCallback((productId: string) => dispatch({ type: 'add', productId }), []);
  const remove = useCallback((productId: string) => dispatch({ type: 'remove', productId }), []);
  const clear = useCallback(() => dispatch({ type: 'clear' }), []);

  const value = useMemo<CartContextValue>(() => {
    const items = state.items
      .map((item) => byId.get(item.productId))
      .filter((product): product is Product => Boolean(product));
    return {
      state,
      items,
      count: items.length,
      subtotalCents: cartSubtotalCents(state, products),
      add,
      remove,
      clear,
    };
  }, [state, byId, products, add, remove, clear]);

  return createElement(CartContext.Provider, { value }, children);
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart precisa estar dentro de CartProvider');
  return value;
}

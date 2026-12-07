import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import type { ReactNode } from 'react';
import { PRODUCTS, type Product } from '../../shared/catalog/schema';
import {
  cartReducer,
  cartSubtotalCents,
  initialCart,
  loadCart,
  saveCart,
  type CartState,
} from '../lib/cart';

interface CartContextValue {
  state: CartState;
  items: Product[];
  count: number;
  subtotalCents: number;
  add: (productId: string) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const KNOWN_IDS = new Set(PRODUCTS.map((product) => product.id));
const BY_ID = new Map(PRODUCTS.map((product) => [product.id, product]));

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, initialCart, (base) => {
    try {
      return loadCart(window.localStorage, KNOWN_IDS);
    } catch {
      return base;
    }
  });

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
      .map((item) => BY_ID.get(item.productId))
      .filter((product): product is Product => Boolean(product));
    return {
      state,
      items,
      count: items.length,
      subtotalCents: cartSubtotalCents(state, PRODUCTS),
      add,
      remove,
      clear,
    };
  }, [state, add, remove, clear]);

  return createElement(CartContext.Provider, { value }, children);
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart precisa estar dentro de CartProvider');
  return value;
}

import type { Product } from '../../shared/catalog/schema';

export interface CartItem {
  productId: string;
}

export interface CartState {
  version: 1;
  items: CartItem[];
}

export type CartAction =
  | { type: 'add'; productId: string }
  | { type: 'remove'; productId: string }
  | { type: 'clear' }
  | { type: 'prune'; knownIds: ReadonlySet<string> }
  | { type: 'hydrate'; state: CartState };

export const CART_STORAGE_KEY = 'loja:carrinho';
export const CART_VERSION = 1 as const;

export const initialCart: CartState = { version: CART_VERSION, items: [] };

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add':
      if (state.items.some((item) => item.productId === action.productId)) return state;
      return { ...state, items: [...state.items, { productId: action.productId }] };
    case 'remove':
      return { ...state, items: state.items.filter((item) => item.productId !== action.productId) };
    case 'clear':
      return initialCart;
    case 'prune': {
      const items = state.items.filter((item) => action.knownIds.has(item.productId));
      return items.length === state.items.length ? state : { ...state, items };
    }
    case 'hydrate':
      return action.state;
    default:
      return state;
  }
}

export function loadCart(
  storage: Pick<Storage, 'getItem'>,
  knownIds?: ReadonlySet<string>,
): CartState {
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    if (!raw) return initialCart;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as { version?: unknown }).version !== CART_VERSION ||
      !Array.isArray((parsed as { items?: unknown }).items)
    ) {
      return initialCart;
    }
    const items = (parsed as { items: unknown[] }).items
      .filter(
        (item): item is CartItem =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as { productId?: unknown }).productId === 'string',
      )
      .filter((item) => (knownIds ? knownIds.has(item.productId) : true));
    const unique = Array.from(new Map(items.map((item) => [item.productId, item])).values());
    return { version: CART_VERSION, items: unique };
  } catch {
    return initialCart;
  }
}

export function saveCart(storage: Pick<Storage, 'setItem'>, state: CartState): void {
  storage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
}

export function cartSubtotalCents(state: CartState, products: Product[]): number {
  const byId = new Map(products.map((product) => [product.id, product]));
  return state.items.reduce((total, item) => total + (byId.get(item.productId)?.precoCentavos ?? 0), 0);
}

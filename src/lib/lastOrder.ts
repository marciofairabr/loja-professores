export const LAST_ORDER_KEY = 'loja:ultimo-pedido';

export function saveLastOrder(id: string): void {
  try {
    window.localStorage.setItem(LAST_ORDER_KEY, id);
  } catch {
    // armazenamento indisponível: a página de obrigado exige a referência na URL
  }
}

export function loadLastOrder(): string | null {
  try {
    return window.localStorage.getItem(LAST_ORDER_KEY);
  } catch {
    return null;
  }
}

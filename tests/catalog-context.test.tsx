// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SEED_PRODUCTS } from '../shared/catalog/schema';
import { CatalogProvider, useCatalog } from '../src/context/CatalogContext';
import { CartProvider, useCart } from '../src/context/CartContext';
import { CART_STORAGE_KEY } from '../src/lib/cart';

function CatalogProbe() {
  const { status, products } = useCatalog();
  return <p>{`${status}:${products.length}`}</p>;
}

function CartProbe() {
  const { items } = useCart();
  return <p>{`itens:${items.length}`}</p>;
}

describe('contexto do catálogo', () => {
  it('carrega do endpoint quando não recebe seed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => SEED_PRODUCTS })),
    );
    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('pronto:9')).toBeInTheDocument();
  });

  it('remove do carrinho produto que sumiu do catálogo', async () => {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({ version: 1, items: [{ productId: 'sumiu' }] }),
    );
    render(
      <CatalogProvider initialProducts={[]}>
        <CartProvider>
          <CartProbe />
        </CartProvider>
      </CatalogProvider>,
    );
    expect(await screen.findByText('itens:0')).toBeInTheDocument();
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(CART_STORAGE_KEY)!).items).toEqual([]),
    );
  });
});

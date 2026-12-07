import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SEED_PRODUCTS, type Product } from '../../shared/catalog/schema';
import { AppRoutes } from '../../src/App';
import { CatalogProvider } from '../../src/context/CatalogContext';
import { CartProvider } from '../../src/context/CartContext';

interface RenderAppOptions {
  path?: string;
  products?: Product[];
  strict?: boolean;
}

export function renderApp({
  path = '/',
  products = SEED_PRODUCTS,
  strict = false,
}: RenderAppOptions = {}) {
  const ui = (
    <CatalogProvider initialProducts={products}>
      <CartProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </CartProvider>
    </CatalogProvider>
  );
  return render(strict ? <StrictMode>{ui}</StrictMode> : ui);
}

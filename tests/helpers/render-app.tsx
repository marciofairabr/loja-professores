import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SEED_PRODUCTS, type Product } from '../../shared/catalog/schema';
import { AppRoutes } from '../../src/App';
import { CatalogProvider } from '../../src/context/CatalogContext';
import { CartProvider } from '../../src/context/CartContext';
import { ConsentProvider } from '../../src/context/ConsentContext';
import { TrackingProvider } from '../../src/context/TrackingContext';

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
    <ConsentProvider>
      <TrackingProvider>
        <CatalogProvider initialProducts={products}>
          <CartProvider>
            <MemoryRouter initialEntries={[path]}>
              <AppRoutes />
            </MemoryRouter>
          </CartProvider>
        </CatalogProvider>
      </TrackingProvider>
    </ConsentProvider>
  );
  return render(strict ? <StrictMode>{ui}</StrictMode> : ui);
}

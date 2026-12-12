import '@fontsource-variable/archivo';
import '@fontsource-variable/caveat';
import '@fontsource-variable/inter';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { CatalogProvider } from './context/CatalogContext';
import { CartProvider } from './context/CartContext';
import { ConsentProvider } from './context/ConsentContext';
import { TrackingProvider } from './context/TrackingContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConsentProvider>
      <TrackingProvider>
        <CatalogProvider>
          <CartProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </CartProvider>
        </CatalogProvider>
      </TrackingProvider>
    </ConsentProvider>
  </StrictMode>,
);

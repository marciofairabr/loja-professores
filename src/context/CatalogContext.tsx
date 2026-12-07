import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { Product } from '../../shared/catalog/schema';
import { getCatalog } from '../lib/api';

export type CatalogStatus = 'carregando' | 'pronto' | 'erro';

export interface CatalogContextValue {
  products: Product[];
  status: CatalogStatus;
  error: string | null;
  reload: () => void;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

export function CatalogProvider({
  children,
  initialProducts,
}: {
  children: ReactNode;
  initialProducts?: Product[];
}) {
  const seeded = initialProducts !== undefined;
  const [products, setProducts] = useState<Product[]>(initialProducts ?? []);
  const [status, setStatus] = useState<CatalogStatus>(seeded ? 'pronto' : 'carregando');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (seeded) return;
    let active = true;
    setStatus('carregando');
    setError(null);

    getCatalog()
      .then((list) => {
        if (!active) return;
        setProducts(list);
        setStatus('pronto');
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o catálogo.');
        setStatus('erro');
      });

    return () => {
      active = false;
    };
  }, [seeded, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  const value = useMemo<CatalogContextValue>(
    () => ({ products, status, error, reload }),
    [products, status, error, reload],
  );

  return createElement(CatalogContext.Provider, { value }, children);
}

export function useCatalog(): CatalogContextValue {
  const value = useContext(CatalogContext);
  if (!value) throw new Error('useCatalog precisa estar dentro de CatalogProvider');
  return value;
}

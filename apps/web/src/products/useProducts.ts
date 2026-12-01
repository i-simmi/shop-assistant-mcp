import { useEffect, useState } from 'react';
import { listProducts, type ProductFilters } from '../api/client';
import type { Product } from '../api/schemas';

const DEBOUNCE_MS = 250;

export interface ProductsState {
  readonly products: readonly Product[];
  readonly total: number;
  readonly loading: boolean;
  readonly error: string | null;
}

// Waits briefly after the last change so typing in the search box does not send a request per key.
export function useProducts(filters: ProductFilters): ProductsState {
  const [state, setState] = useState<ProductsState>({ products: [], total: 0, loading: true, error: null });
  const key = JSON.stringify(filters);

  useEffect(() => {
    let current = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    const timer = window.setTimeout(() => {
      listProducts(JSON.parse(key) as ProductFilters).then(
        (list) => {
          if (current) setState({ products: list.products, total: list.total, loading: false, error: null });
        },
        (error: unknown) => {
          if (current) {
            setState({
              products: [],
              total: 0,
              loading: false,
              error: error instanceof Error ? error.message : 'The catalogue could not be loaded.',
            });
          }
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [key]);

  return state;
}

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

interface Result {
  readonly key: string;
  readonly products: readonly Product[];
  readonly total: number;
  readonly error: string | null;
}

// Waits briefly after the last change so typing in the search box does not send a request per key.
// Each result is tagged with the filters it answers, so a late answer for old filters is ignored.
export function useProducts(filters: ProductFilters): ProductsState {
  const [result, setResult] = useState<Result | null>(null);
  const key = JSON.stringify(filters);

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => {
      listProducts(JSON.parse(key) as ProductFilters).then(
        (list) => {
          if (current) setResult({ key, products: list.products, total: list.total, error: null });
        },
        (error: unknown) => {
          if (current) {
            setResult({
              key,
              products: [],
              total: 0,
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

  const answered = result?.key === key;
  return {
    products: answered ? result.products : [],
    total: answered ? result.total : 0,
    loading: !answered,
    error: answered ? result.error : null,
  };
}

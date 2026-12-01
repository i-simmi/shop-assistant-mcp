import { SEED_PRODUCTS } from './seed';
import { searchProducts, type SearchCriteria } from './search';
import type { Product } from './types';

export function createCatalogue(products: readonly Product[] = SEED_PRODUCTS) {
  const byId = new Map<string, Product>();
  for (const product of products) {
    if (byId.has(product.id)) {
      throw new Error(`Duplicate product id: ${product.id}`);
    }
    byId.set(product.id, product);
  }
  return {
    size: byId.size,
    list: (): readonly Product[] => products,
    get: (productId: string): Product | undefined => byId.get(productId),
    search: (criteria: SearchCriteria) => searchProducts(products, criteria),
  };
}

export type Catalogue = ReturnType<typeof createCatalogue>;

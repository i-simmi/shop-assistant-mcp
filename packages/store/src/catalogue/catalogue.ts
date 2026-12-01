/**
 * The catalogue: an indexed, read-only view of the products. Looking products up by id
 * goes through a Map so the cart can check stock without scanning the whole list.
 */
import { SEED_PRODUCTS } from './seed';
import { searchProducts, type SearchCriteria, type SearchResult } from './search';
import type { Product } from './types';

/** Read-only access to the products on sale. */
export interface Catalogue {
  /** Number of products on sale. */
  readonly size: number;
  /** Every product, in the order it was loaded. */
  list(): readonly Product[];
  /** Finds one product by its id, or undefined when no such product exists. */
  get(productId: string): Product | undefined;
  /** Runs a filtered, sorted search over the products. */
  search(criteria: SearchCriteria): SearchResult;
}

/**
 * Builds a catalogue from a list of products. Throws when two products share an id,
 * because a duplicate would make the cart ambiguous.
 */
export function createCatalogue(products: readonly Product[] = SEED_PRODUCTS): Catalogue {
  const byId = new Map<string, Product>();
  for (const product of products) {
    if (byId.has(product.id)) {
      throw new Error(`Duplicate product id: ${product.id}`);
    }
    byId.set(product.id, product);
  }
  return {
    size: byId.size,
    list: () => products,
    get: (productId) => byId.get(productId),
    search: (criteria) => searchProducts(products, criteria),
  };
}

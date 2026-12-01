/** Public entry point for the catalogue: the product types, the seed data, search and the catalogue itself. */
export { createCatalogue, type Catalogue } from './catalogue';
export { SEED_PRODUCTS } from './seed';
export {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  SORT_ORDERS,
  searchProducts,
  type SearchCriteria,
  type SearchResult,
  type SortOrder,
} from './search';
export { CATEGORIES, type Category, type Product } from './types';

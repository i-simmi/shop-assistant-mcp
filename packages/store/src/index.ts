/**
 * The store package: the catalogue, the cart and their persistence, with no framework
 * and no HTTP. createStore wires them together for the server and the MCP process.
 */
import { createCatalogue, type Catalogue } from './catalogue/catalogue';
import type { Product } from './catalogue/types';
import { createCartService, type CartService } from './cart/service';
import { createMemoryCartRepository, type CartRepository } from './cart/repository';
import { createSqliteCartRepository } from './cart/sqlite-repository';

export * from './money';
export * from './catalogue';
export * from './cart';
export {
  createCartService,
  type CartFailure,
  type CartResult,
  type CartService,
  type CartView,
} from './cart/service';
export { createMemoryCartRepository, type CartRepository } from './cart/repository';
export { createSqliteCartRepository } from './cart/sqlite-repository';

/** Everything the server needs from the store, behind one object. */
export interface Store {
  readonly catalogue: Catalogue;
  readonly carts: CartRepository;
  readonly cart: CartService;
  /** Closes the database. Call once when the process stops. */
  close(): void;
}

/** Options for {@link createStore}. Without a database path the carts live in memory and vanish on restart. */
export interface StoreOptions {
  /** A SQLite file path, or ":memory:" (the default). */
  readonly databasePath?: string;
  /** Replaces the seed catalogue, for tests. */
  readonly products?: readonly Product[];
}

/** Builds a store with the catalogue, the cart repository and the cart service connected. */
export function createStore(options: StoreOptions = {}): Store {
  const catalogue = createCatalogue(options.products);
  const carts = options.databasePath
    ? createSqliteCartRepository(options.databasePath)
    : createMemoryCartRepository();
  const cart = createCartService(catalogue, carts);
  return {
    catalogue,
    carts,
    cart,
    close: () => carts.close(),
  };
}

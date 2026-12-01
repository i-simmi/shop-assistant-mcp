import { createCatalogue } from './catalogue/catalogue';
import { createCartService } from './cart/service';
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

export interface StoreOptions {
  // Omit for in-memory carts; pass a file path for carts that survive a restart.
  readonly databasePath?: string;
}

export function createStore(options: StoreOptions = {}) {
  const catalogue = createCatalogue();
  const carts: CartRepository = options.databasePath
    ? createSqliteCartRepository(options.databasePath)
    : createMemoryCartRepository();
  return {
    catalogue,
    carts,
    cart: createCartService(catalogue, carts),
    close: () => carts.close(),
  };
}

export type Store = ReturnType<typeof createStore>;

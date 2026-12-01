/**
 * Where carts are kept. The rest of the code talks to this small interface only, so the
 * SQLite database can be swapped for the in-memory version in tests (and back).
 */
import type { Cart, CartItem } from './types';

/** Loads and saves whole carts by cart id. A cart id is whatever the shopper's browser or client sends. */
export interface CartRepository {
  /** Returns the cart for this id, or an empty Map when none has been saved. */
  load(cartId: string): Map<string, CartItem>;
  /** Saves the cart for this id. An empty cart removes the stored row. */
  save(cartId: string, cart: Cart): void;
  /** Releases any resource the repository holds (for example a database file). */
  close(): void;
}

/**
 * An in-memory repository. Used by the tests and by anything that does not need carts
 * to survive a restart. It returns copies, so a caller cannot change a stored cart by accident.
 */
export function createMemoryCartRepository(): CartRepository {
  const carts = new Map<string, Map<string, CartItem>>();
  return {
    load: (cartId) => new Map(carts.get(cartId) ?? []),
    save: (cartId, cart) => {
      if (cart.size === 0) {
        carts.delete(cartId);
      } else {
        carts.set(cartId, new Map(cart));
      }
    },
    close: () => carts.clear(),
  };
}

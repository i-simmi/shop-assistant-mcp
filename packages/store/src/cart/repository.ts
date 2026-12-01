import type { Cart, CartItem } from './types';

export interface CartRepository {
  load(cartId: string): Map<string, CartItem>;
  save(cartId: string, cart: Cart): void;
  close(): void;
}

// Returns copies, so a caller cannot change a stored cart by accident.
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

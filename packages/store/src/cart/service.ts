// The one place that joins catalogue, reducer and repository. Every channel (REST, assistant,
// MCP) changes a cart through here, so a change means the same thing whoever asked for it.
import type { Catalogue } from '../catalogue/catalogue';
import type { Product } from '../catalogue/types';
import { ADD_ITEM, CLEAR_CART, REMOVE, SET_QUANTITY, type CartAction, type ProductSnapshot } from './actions';
import { cartReducer, initialCartState } from './reducer';
import type { CartRepository } from './repository';
import { getTotals } from './totals';
import type { CartItem, CartState } from './types';

export interface CartView {
  readonly cartId: string;
  readonly items: readonly CartItem[];
  readonly totalQuantity: number;
  readonly totalCents: number;
}

export interface CartFailure {
  readonly code: 'unknown_product' | 'not_in_cart' | 'cart_rule';
  readonly message: string;
}

export type CartResult = { ok: true; cart: CartView } | { ok: false; failure: CartFailure };

export function createCartService(catalogue: Catalogue, carts: CartRepository) {
  function apply(cartId: string, action: CartAction): CartResult {
    const current: CartState = { ...initialCartState, cart: carts.load(cartId) };
    const next = cartReducer(current, action);
    if (next.error !== null) {
      return { ok: false, failure: { code: 'cart_rule', message: next.error } };
    }
    carts.save(cartId, next.cart);
    return { ok: true, cart: toView(cartId, next.cart) };
  }

  function snapshotOf(
    productId: string,
  ): { ok: true; product: ProductSnapshot } | { ok: false; failure: CartFailure } {
    const product = catalogue.get(productId);
    if (!product) {
      return {
        ok: false,
        failure: {
          code: 'unknown_product',
          message: `No product has the id "${productId}". Search the catalogue for the right id.`,
        },
      };
    }
    return { ok: true, product: snapshotFrom(product) };
  }

  return {
    view: (cartId: string): CartView => toView(cartId, carts.load(cartId)),

    add(cartId: string, productId: string, quantity: number): CartResult {
      const found = snapshotOf(productId);
      if (!found.ok) return found;
      return apply(cartId, { type: ADD_ITEM, payload: { product: found.product, quantity } });
    },

    setQuantity(cartId: string, productId: string, quantity: number): CartResult {
      const found = snapshotOf(productId);
      if (!found.ok) return found;
      return apply(cartId, { type: SET_QUANTITY, payload: { product: found.product, quantity } });
    },

    remove(cartId: string, productId: string): CartResult {
      if (!carts.load(cartId).has(productId)) {
        return {
          ok: false,
          failure: {
            code: 'not_in_cart',
            message: `"${productId}" is not in the cart, so nothing was removed.`,
          },
        };
      }
      return apply(cartId, { type: REMOVE, payload: { productId } });
    },

    clear(cartId: string): CartResult {
      return apply(cartId, { type: CLEAR_CART });
    },
  };
}

export type CartService = ReturnType<typeof createCartService>;

function snapshotFrom(product: Product): ProductSnapshot {
  return { productId: product.id, name: product.name, priceCents: product.priceCents, stock: product.stock };
}

// Lines are sorted by name so the same cart always reads the same way.
function toView(cartId: string, cart: ReadonlyMap<string, CartItem>): CartView {
  const items = [...cart.values()].sort((a, b) => a.name.localeCompare(b.name));
  const totals = getTotals(cart);
  return { cartId, items, totalQuantity: totals.totalQuantity, totalCents: totals.totalCents };
}

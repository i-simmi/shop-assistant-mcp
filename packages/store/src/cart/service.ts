/**
 * The cart service: the one place that combines the catalogue, the reducer and the
 * repository. The REST routes, the assistant's tools and the MCP server all call it, so
 * a cart changes in exactly one way no matter who asked for the change.
 */
import type { Catalogue } from '../catalogue/catalogue';
import type { Product } from '../catalogue/types';
import { ADD_ITEM, CLEAR_CART, REMOVE, SET_QUANTITY, type CartAction, type ProductSnapshot } from './actions';
import { cartReducer, initialCartState } from './reducer';
import type { CartRepository } from './repository';
import { getTotals } from './totals';
import type { CartItem, CartState } from './types';

/** A cart as callers see it: its lines in a stable order, and the totals in cents. */
export interface CartView {
  readonly cartId: string;
  readonly items: readonly CartItem[];
  readonly totalQuantity: number;
  readonly totalCents: number;
}

/** Why a cart change was refused. The code is for callers that branch; the message is for people and models. */
export interface CartFailure {
  readonly code: 'unknown_product' | 'not_in_cart' | 'cart_rule';
  readonly message: string;
}

/** The outcome of a cart change: the new cart, or the reason it was refused (and the cart is unchanged). */
export type CartResult = { ok: true; cart: CartView } | { ok: false; failure: CartFailure };

/** The operations the rest of the system uses to read and change carts. */
export interface CartService {
  view(cartId: string): CartView;
  add(cartId: string, productId: string, quantity: number): CartResult;
  setQuantity(cartId: string, productId: string, quantity: number): CartResult;
  remove(cartId: string, productId: string): CartResult;
  clear(cartId: string): CartResult;
}

/** Builds the cart service over a catalogue and a repository. */
export function createCartService(catalogue: Catalogue, carts: CartRepository): CartService {
  /** Loads the cart, runs one reducer action on it, and saves the result only if the action succeeded. */
  function apply(cartId: string, action: CartAction): CartResult {
    const current: CartState = { ...initialCartState, cart: carts.load(cartId) };
    const next = cartReducer(current, action);
    if (next.error !== null) {
      return { ok: false, failure: { code: 'cart_rule', message: next.error } };
    }
    carts.save(cartId, next.cart);
    return { ok: true, cart: toView(cartId, next.cart) };
  }

  /** Looks a product up and returns its snapshot, or a failure the caller can show. */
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
    view: (cartId) => toView(cartId, carts.load(cartId)),

    add(cartId, productId, quantity) {
      const found = snapshotOf(productId);
      if (!found.ok) return found;
      return apply(cartId, { type: ADD_ITEM, payload: { product: found.product, quantity } });
    },

    setQuantity(cartId, productId, quantity) {
      const found = snapshotOf(productId);
      if (!found.ok) return found;
      return apply(cartId, { type: SET_QUANTITY, payload: { product: found.product, quantity } });
    },

    remove(cartId, productId) {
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

    clear(cartId) {
      return apply(cartId, { type: CLEAR_CART });
    },
  };
}

/** Copies the fields the reducer keeps for a product, so a cart line never reads the catalogue directly. */
function snapshotFrom(product: Product): ProductSnapshot {
  return { productId: product.id, name: product.name, priceCents: product.priceCents, stock: product.stock };
}

/** Builds the view a caller sees: lines sorted by name, with totals. */
function toView(cartId: string, cart: ReadonlyMap<string, CartItem>): CartView {
  const items = [...cart.values()].sort((a, b) => a.name.localeCompare(b.name));
  const totals = getTotals(cart);
  return { cartId, items, totalQuantity: totals.totalQuantity, totalCents: totals.totalCents };
}

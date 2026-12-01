/**
 * The cart reducer. This is the original cart app's design (action types, a Map of
 * lines, copy-on-write updates) extended with add-to-cart and set-quantity, plus stock
 * checks. It is pure: it never mutates the state it receives, so a test can compare
 * the before and after states.
 *
 * Rules that a failed action follows: the cart does not change, and state.error says
 * why in words a shopper or a model can read. A failed action is not a thrown error,
 * because a shopper typing a quantity too large is normal, not a bug.
 */
import {
  ADD_ITEM,
  CLEAR_CART,
  CLEAR_ERROR,
  DECREASE,
  DISPLAY,
  INCREASE,
  LOADING,
  REMOVE,
  SET_QUANTITY,
  type CartAction,
  type ProductSnapshot,
} from './actions';
import type { Cart, CartItem, CartState } from './types';

/** The state a new cart starts in. */
export const initialCartState: CartState = {
  cart: new Map(),
  loading: false,
  error: null,
};

/** Returns a copy of the state with a new cart and no error. */
function withCart(state: CartState, cart: Cart): CartState {
  return { ...state, cart, error: null };
}

/** Returns a copy of the state that keeps the cart and reports an error. */
function withError(state: CartState, message: string): CartState {
  return { ...state, error: message };
}

/** Explains why a quantity cannot be put in the cart, or returns null when it can. */
function stockProblem(product: ProductSnapshot, wanted: number): string | null {
  if (product.stock <= 0) {
    return `${product.name} is sold out.`;
  }
  if (wanted > product.stock) {
    return `Only ${product.stock} of ${product.name} are in stock, so ${wanted} cannot be added.`;
  }
  return null;
}

/** True when the number is a whole number of units, at least one. */
function isPositiveWhole(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

/**
 * Applies one action to the cart state and returns the next state.
 * Throws only for an action type it does not know, which is a programming error.
 */
export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case CLEAR_CART:
      return withCart(state, new Map());

    case REMOVE: {
      const { productId } = action.payload;
      if (!state.cart.has(productId)) {
        return withError(state, `That product is not in the cart.`);
      }
      const next = new Map(state.cart);
      next.delete(productId);
      return withCart(state, next);
    }

    case INCREASE: {
      const { productId } = action.payload;
      const item = state.cart.get(productId);
      if (!item) {
        return withError(state, `That product is not in the cart.`);
      }
      const problem = stockProblem(item, item.quantity + 1);
      if (problem) {
        return withError(state, problem);
      }
      return withCart(state, replaceLine(state.cart, { ...item, quantity: item.quantity + 1 }));
    }

    case DECREASE: {
      const { productId } = action.payload;
      const item = state.cart.get(productId);
      if (!item) {
        return withError(state, `That product is not in the cart.`);
      }
      // Taking the last unit removes the line, the same as the original cart app.
      if (item.quantity === 1) {
        const next = new Map(state.cart);
        next.delete(productId);
        return withCart(state, next);
      }
      return withCart(state, replaceLine(state.cart, { ...item, quantity: item.quantity - 1 }));
    }

    case ADD_ITEM: {
      const { product, quantity } = action.payload;
      if (!isPositiveWhole(quantity)) {
        return withError(state, `The quantity must be a whole number of at least 1.`);
      }
      const existing = state.cart.get(product.productId)?.quantity ?? 0;
      const total = existing + quantity;
      const problem = stockProblem(product, total);
      if (problem) {
        return withError(state, problem);
      }
      return withCart(state, replaceLine(state.cart, lineFor(product, total)));
    }

    case SET_QUANTITY: {
      const { product, quantity } = action.payload;
      if (!Number.isInteger(quantity) || quantity < 0) {
        return withError(state, `The quantity must be a whole number, zero or more.`);
      }
      if (quantity === 0) {
        const next = new Map(state.cart);
        next.delete(product.productId);
        return withCart(state, next);
      }
      const problem = stockProblem(product, quantity);
      if (problem) {
        return withError(state, problem);
      }
      return withCart(state, replaceLine(state.cart, lineFor(product, quantity)));
    }

    case LOADING:
      return { ...state, loading: true };

    case DISPLAY: {
      const next = new Map<string, CartItem>(action.payload.items.map((item) => [item.productId, item]));
      return { ...state, cart: next, loading: false, error: null };
    }

    case CLEAR_ERROR:
      return { ...state, error: null };

    default: {
      // An action type this reducer does not know is a bug in the caller, so fail loudly.
      const unknown: never = action;
      throw new Error(`No matching cart action type: ${(unknown as { type: string }).type}`);
    }
  }
}

/** Builds a cart line from a product snapshot and a quantity. */
function lineFor(product: ProductSnapshot, quantity: number): CartItem {
  return {
    productId: product.productId,
    name: product.name,
    priceCents: product.priceCents,
    stock: product.stock,
    quantity,
  };
}

/** Copies the cart and puts one line in it, leaving the original Map untouched. */
function replaceLine(cart: Cart, line: CartItem): Cart {
  const next = new Map(cart);
  next.set(line.productId, line);
  return next;
}

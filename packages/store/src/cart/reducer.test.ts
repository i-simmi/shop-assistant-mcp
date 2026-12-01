import { describe, expect, it } from 'vitest';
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
import { cartReducer, initialCartState } from './reducer';
import { getTotals } from './totals';
import type { CartItem, CartState } from './types';

const phone: ProductSnapshot = { productId: 'phone', name: 'Test Phone', priceCents: 10000, stock: 3 };
const case_: ProductSnapshot = { productId: 'case', name: 'Test Case', priceCents: 1550, stock: 50 };
const soldOut: ProductSnapshot = { productId: 'lamp', name: 'Test Lamp', priceCents: 2000, stock: 0 };

/** Runs a list of actions from the initial state and returns the final state. */
function run(actions: CartAction[], from: CartState = initialCartState): CartState {
  return actions.reduce(cartReducer, from);
}

const qty = (state: CartState, id: string) => state.cart.get(id)?.quantity ?? 0;

describe('cartReducer: adding and setting quantities', () => {
  it('adds a product as a new line', () => {
    const state = run([{ type: ADD_ITEM, payload: { product: phone, quantity: 2 } }]);
    expect(qty(state, 'phone')).toBe(2);
    expect(state.cart.get('phone')).toEqual({ ...phone, quantity: 2 });
    expect(state.error).toBeNull();
  });

  it('adds to an existing line when the same product is added again', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: phone, quantity: 1 } },
      { type: ADD_ITEM, payload: { product: phone, quantity: 2 } },
    ]);
    expect(qty(state, 'phone')).toBe(3);
  });

  it('refuses to add more than the stock, and leaves the cart as it was', () => {
    const before = run([{ type: ADD_ITEM, payload: { product: phone, quantity: 2 } }]);
    const after = cartReducer(before, { type: ADD_ITEM, payload: { product: phone, quantity: 2 } });
    expect(qty(after, 'phone')).toBe(2);
    expect(after.error).toBe('Only 3 of Test Phone are in stock, so 4 cannot be added.');
  });

  it('refuses a sold-out product with a clear message', () => {
    const state = run([{ type: ADD_ITEM, payload: { product: soldOut, quantity: 1 } }]);
    expect(state.cart.size).toBe(0);
    expect(state.error).toBe('Test Lamp is sold out.');
  });

  it('refuses a quantity that is not a positive whole number', () => {
    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      const state = run([{ type: ADD_ITEM, payload: { product: phone, quantity } }]);
      expect(state.cart.size).toBe(0);
      expect(state.error).toMatch(/whole number/);
    }
  });

  it('sets an exact quantity, creating the line if needed', () => {
    const state = run([{ type: SET_QUANTITY, payload: { product: case_, quantity: 7 } }]);
    expect(qty(state, 'case')).toBe(7);
  });

  it('removes the line when the quantity is set to zero', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: case_, quantity: 2 } },
      { type: SET_QUANTITY, payload: { product: case_, quantity: 0 } },
    ]);
    expect(state.cart.has('case')).toBe(false);
  });

  it('refuses a set-quantity above stock and a negative quantity', () => {
    const over = run([{ type: SET_QUANTITY, payload: { product: phone, quantity: 4 } }]);
    expect(over.cart.size).toBe(0);
    expect(over.error).toMatch(/Only 3 of Test Phone/);
    const negative = run([{ type: SET_QUANTITY, payload: { product: phone, quantity: -2 } }]);
    expect(negative.error).toMatch(/zero or more/);
  });
});

describe('cartReducer: the original actions', () => {
  it('INCREASE adds one unit while stock allows, and refuses past the stock', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: phone, quantity: 2 } },
      { type: INCREASE, payload: { productId: 'phone' } },
    ]);
    expect(qty(state, 'phone')).toBe(3);
    const blocked = cartReducer(state, { type: INCREASE, payload: { productId: 'phone' } });
    expect(qty(blocked, 'phone')).toBe(3);
    expect(blocked.error).toMatch(/Only 3 of Test Phone/);
  });

  it('INCREASE on a product not in the cart reports an error', () => {
    const state = run([{ type: INCREASE, payload: { productId: 'nothing' } }]);
    expect(state.error).toBe('That product is not in the cart.');
  });

  it('DECREASE takes one unit, and removes the line at one unit', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: case_, quantity: 2 } },
      { type: DECREASE, payload: { productId: 'case' } },
    ]);
    expect(qty(state, 'case')).toBe(1);
    const gone = cartReducer(state, { type: DECREASE, payload: { productId: 'case' } });
    expect(gone.cart.has('case')).toBe(false);
  });

  it('REMOVE deletes a line whatever its quantity, and reports a missing one', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: case_, quantity: 5 } },
      { type: REMOVE, payload: { productId: 'case' } },
    ]);
    expect(state.cart.size).toBe(0);
    expect(run([{ type: REMOVE, payload: { productId: 'case' } }]).error).toBe(
      'That product is not in the cart.',
    );
  });

  it('CLEAR_CART empties the cart', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: phone, quantity: 1 } },
      { type: ADD_ITEM, payload: { product: case_, quantity: 1 } },
      { type: CLEAR_CART },
    ]);
    expect(state.cart.size).toBe(0);
  });

  it('LOADING marks the cart as loading and DISPLAY replaces it and stops loading', () => {
    const loading = run([{ type: LOADING }]);
    expect(loading.loading).toBe(true);
    const items: CartItem[] = [{ ...case_, quantity: 2 }];
    const shown = cartReducer(loading, { type: DISPLAY, payload: { items } });
    expect(shown.loading).toBe(false);
    expect(qty(shown, 'case')).toBe(2);
    expect(shown.cart.size).toBe(1);
  });

  it('CLEAR_ERROR forgets the last error and keeps the cart', () => {
    const state = run([
      { type: ADD_ITEM, payload: { product: case_, quantity: 1 } },
      { type: REMOVE, payload: { productId: 'nothing' } },
      { type: CLEAR_ERROR },
    ]);
    expect(state.error).toBeNull();
    expect(qty(state, 'case')).toBe(1);
  });

  it('successful actions clear an earlier error', () => {
    const state = run([
      { type: REMOVE, payload: { productId: 'nothing' } },
      { type: ADD_ITEM, payload: { product: case_, quantity: 1 } },
    ]);
    expect(state.error).toBeNull();
  });

  it('never mutates the state it was given', () => {
    const before = run([{ type: ADD_ITEM, payload: { product: phone, quantity: 1 } }]);
    const snapshot = new Map(before.cart);
    cartReducer(before, { type: INCREASE, payload: { productId: 'phone' } });
    cartReducer(before, { type: CLEAR_CART });
    expect(before.cart).toEqual(snapshot);
    expect(before.cart.get('phone')?.quantity).toBe(1);
  });

  it('throws for an action type it does not know, because that is a caller bug', () => {
    const unknown = { type: 'NOT_AN_ACTION' } as unknown as CartAction;
    expect(() => cartReducer(initialCartState, unknown)).toThrow(
      'No matching cart action type: NOT_AN_ACTION',
    );
  });
});

describe('getTotals', () => {
  it('is zero for an empty cart', () => {
    expect(getTotals(new Map())).toEqual({ totalQuantity: 0, totalCents: 0 });
  });

  it('multiplies each line by its quantity, once', () => {
    // Regression for the original app, which added the running amount into the total
    // on every line: two lines of 2 x $10.00 and 1 x $15.50 must total $35.50.
    const state = run([
      { type: ADD_ITEM, payload: { product: phone, quantity: 2 } },
      { type: ADD_ITEM, payload: { product: case_, quantity: 1 } },
    ]);
    expect(getTotals(state.cart)).toEqual({ totalQuantity: 3, totalCents: 2 * 10000 + 1550 });
  });
});

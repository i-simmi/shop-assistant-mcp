/**
 * Cart action types. These string constants are the ones from the original cart app,
 * kept as they were; ADD_ITEM and SET_QUANTITY are the additions for the assistant.
 * Each action carries a payload with what the reducer needs and nothing else.
 */
import type { CartItem } from './types';

/** Empties the cart. */
export const CLEAR_CART = 'CLEAR_CART';
/** Removes one product line from the cart, whatever its quantity. */
export const REMOVE = 'REMOVE';
/** Adds one unit to a line that is already in the cart, if stock allows. */
export const INCREASE = 'INCREASE';
/** Takes one unit off a line; a line at one unit is removed. */
export const DECREASE = 'DECREASE';
/** Marks the cart as loading while it is fetched from the server. */
export const LOADING = 'LOADING';
/** Replaces the whole cart with the given lines, for example after a fetch. */
export const DISPLAY = 'DISPLAY';
/** Adds a quantity of a product to the cart, checking stock. */
export const ADD_ITEM = 'ADD_ITEM';
/** Sets the exact quantity of a product; zero removes it. */
export const SET_QUANTITY = 'SET_QUANTITY';
/** Forgets the last error so the interface can stop showing it. */
export const CLEAR_ERROR = 'CLEAR_ERROR';

/** The product details the reducer needs to add a line: enough to show it and check its stock. */
export type ProductSnapshot = Omit<CartItem, 'quantity'>;

/** Every action the cart reducer understands. */
export type CartAction =
  | { type: typeof CLEAR_CART }
  | { type: typeof REMOVE; payload: { productId: string } }
  | { type: typeof INCREASE; payload: { productId: string } }
  | { type: typeof DECREASE; payload: { productId: string } }
  | { type: typeof LOADING }
  | { type: typeof DISPLAY; payload: { items: readonly CartItem[] } }
  | { type: typeof ADD_ITEM; payload: { product: ProductSnapshot; quantity: number } }
  | { type: typeof SET_QUANTITY; payload: { product: ProductSnapshot; quantity: number } }
  | { type: typeof CLEAR_ERROR };

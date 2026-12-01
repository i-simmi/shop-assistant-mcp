// The first six constants are the original cart app's action types, unchanged. ADD_ITEM,
// SET_QUANTITY and CLEAR_ERROR are new.
import type { CartItem } from './types';

export const CLEAR_CART = 'CLEAR_CART';
export const REMOVE = 'REMOVE';
export const INCREASE = 'INCREASE';
export const DECREASE = 'DECREASE';
export const LOADING = 'LOADING';
export const DISPLAY = 'DISPLAY';
export const ADD_ITEM = 'ADD_ITEM';
export const SET_QUANTITY = 'SET_QUANTITY';
export const CLEAR_ERROR = 'CLEAR_ERROR';

export type ProductSnapshot = Omit<CartItem, 'quantity'>;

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

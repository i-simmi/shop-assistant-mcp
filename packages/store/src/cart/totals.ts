/**
 * Cart totals in integer cents. The original cart app added the running amount into
 * the total on every line, which over-counted once there were two or more lines; here
 * each line contributes quantity times price, once.
 */
import type { Cart } from './types';

/** The number of units in the cart and what they cost together, in cents. */
export interface CartTotals {
  readonly totalQuantity: number;
  readonly totalCents: number;
}

/** Adds up every line of the cart. An empty cart totals zero. */
export function getTotals(cart: Cart): CartTotals {
  let totalQuantity = 0;
  let totalCents = 0;
  for (const item of cart.values()) {
    totalQuantity += item.quantity;
    totalCents += item.quantity * item.priceCents;
  }
  return { totalQuantity, totalCents };
}

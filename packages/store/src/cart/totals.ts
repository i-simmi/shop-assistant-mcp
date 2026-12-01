import type { Cart } from './types';

// The original app added the running amount into the total on every line, so two lines were
// over-counted. Each line now counts once, as quantity times price.
export function getTotals(cart: Cart): { totalQuantity: number; totalCents: number } {
  let totalQuantity = 0;
  let totalCents = 0;
  for (const item of cart.values()) {
    totalQuantity += item.quantity;
    totalCents += item.quantity * item.priceCents;
  }
  return { totalQuantity, totalCents };
}

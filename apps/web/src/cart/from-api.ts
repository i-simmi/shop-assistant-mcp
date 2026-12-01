import type { CartItem } from '@shop/store/cart';
import type { ApiCart } from '../api/schemas';

export function toCartItems(cart: ApiCart): CartItem[] {
  return cart.items.map((line) => ({
    productId: line.productId,
    name: line.name,
    priceCents: line.unitPriceCents,
    stock: line.stock,
    quantity: line.quantity,
  }));
}

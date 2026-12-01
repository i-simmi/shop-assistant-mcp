/**
 * Cart types. The cart is a Map from product id to one line, as in the original cart
 * app: a Map makes "is this product already in the cart?" a single lookup and keeps the
 * reducer's copy-on-write updates simple.
 */

/** One line of the cart. The name, price and stock are copied from the product when the line is written. */
export interface CartItem {
  readonly productId: string;
  readonly name: string;
  readonly priceCents: number;
  /** Units on the shelf when the line was last written. The server checks the real figure again. */
  readonly stock: number;
  readonly quantity: number;
}

/** The cart itself: product id to line. */
export type Cart = ReadonlyMap<string, CartItem>;

/** Everything the reducer holds: the cart, whether it is loading, and the last error to show. */
export interface CartState {
  readonly cart: Cart;
  readonly loading: boolean;
  readonly error: string | null;
}

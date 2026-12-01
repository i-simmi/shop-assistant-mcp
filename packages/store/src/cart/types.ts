// A cart is a Map from product id to one line, as in the original app: one lookup answers
// "is this product already in the cart?".

export interface CartItem {
  readonly productId: string;
  readonly name: string;
  readonly priceCents: number;
  // The stock figure when the line was written. The server checks again on every write.
  readonly stock: number;
  readonly quantity: number;
}

export type Cart = ReadonlyMap<string, CartItem>;

export interface CartState {
  readonly cart: Cart;
  readonly loading: boolean;
  readonly error: string | null;
}

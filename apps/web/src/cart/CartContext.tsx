import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useState,
  type ReactNode,
} from 'react';
import {
  ADD_ITEM,
  CLEAR_CART,
  CLEAR_ERROR,
  DECREASE,
  DISPLAY,
  INCREASE,
  LOADING,
  REMOVE,
  cartReducer,
  initialCartState,
  type Cart,
  type CartAction,
  type CartItem,
} from '@shop/store/cart';
import { cartApi, type CartApi } from '../api/client';
import type { ApiCart, Product } from '../api/schemas';
import { loadOrCreateCartId } from './cart-id';
import { toCartItems } from './from-api';

export interface CartContextValue {
  readonly cart: Cart;
  readonly loading: boolean;
  readonly error: string | null;
  readonly cartId: string;
  add(product: Product): void;
  increase(productId: string): void;
  decrease(productId: string): void;
  remove(productId: string): void;
  clear(): void;
  show(items: readonly CartItem[]): void;
  dismissError(): void;
}

const CartContext = createContext<CartContextValue | null>(null);

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

interface CartProviderProps {
  readonly children: ReactNode;
  readonly api?: CartApi;
  readonly cartId?: string;
}

// The change is shown at once through the same reducer the server uses; the server's answer then
// replaces the local copy. If the server refuses, the cart is reloaded so the page never shows a
// cart the server does not have.
export function CartProvider({ children, api = cartApi, cartId: givenCartId }: CartProviderProps) {
  const [cartId] = useState(() => givenCartId ?? loadOrCreateCartId());
  const [state, dispatch] = useReducer(cartReducer, initialCartState);
  const [serverError, setServerError] = useState<string | null>(null);

  const show = useCallback(
    (items: readonly CartItem[]) => dispatch({ type: DISPLAY, payload: { items } }),
    [],
  );

  const refresh = useCallback(
    () =>
      api.getCart(cartId).then(
        (cart) => show(toCartItems(cart)),
        (error: unknown) => setServerError(messageOf(error)),
      ),
    [api, cartId, show],
  );

  useEffect(() => {
    dispatch({ type: LOADING });
    void refresh();
  }, [refresh]);

  // Returns false when the reducer refuses the change (stock, unknown line); then nothing is sent.
  const applyLocally = (action: CartAction): boolean => {
    const next = cartReducer(state, action);
    dispatch(action);
    return next.error === null;
  };

  const sync = (request: () => Promise<ApiCart>) => {
    setServerError(null);
    request().then(
      (cart) => show(toCartItems(cart)),
      (error: unknown) => {
        setServerError(messageOf(error));
        void refresh();
      },
    );
  };

  const value: CartContextValue = {
    cart: state.cart,
    loading: state.loading,
    error: state.error ?? serverError,
    cartId,
    add(product) {
      const snapshot = {
        productId: product.id,
        name: product.name,
        priceCents: product.priceCents,
        stock: product.stock,
      };
      if (applyLocally({ type: ADD_ITEM, payload: { product: snapshot, quantity: 1 } })) {
        sync(() => api.addItem(cartId, product.id, 1));
      }
    },
    increase(productId) {
      const line = state.cart.get(productId);
      if (line && applyLocally({ type: INCREASE, payload: { productId } })) {
        sync(() => api.setQuantity(cartId, productId, line.quantity + 1));
      }
    },
    decrease(productId) {
      const line = state.cart.get(productId);
      if (line && applyLocally({ type: DECREASE, payload: { productId } })) {
        sync(() =>
          line.quantity === 1
            ? api.removeItem(cartId, productId)
            : api.setQuantity(cartId, productId, line.quantity - 1),
        );
      }
    },
    remove(productId) {
      if (applyLocally({ type: REMOVE, payload: { productId } })) {
        sync(() => api.removeItem(cartId, productId));
      }
    },
    clear() {
      applyLocally({ type: CLEAR_CART });
      sync(() => api.clear(cartId));
    },
    show,
    dismissError() {
      dispatch({ type: CLEAR_ERROR });
      setServerError(null);
    },
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) {
    throw new Error('useCart must be used inside a CartProvider');
  }
  return value;
}

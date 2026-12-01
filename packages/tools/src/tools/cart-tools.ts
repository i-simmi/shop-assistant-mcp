import { formatCents, type CartFailure, type CartResult, type CartView } from '@shop/store';
import { z } from 'zod';
import { defineTool } from '../define';
import { fail, succeed, type JsonValue, type ToolFailure, type ToolResult } from '../result';

const MAX_UNITS = 20;
const MAX_REMOVALS = 20;

export function presentCart(view: CartView): { [key: string]: JsonValue } {
  return {
    cartId: view.cartId,
    items: view.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: formatCents(item.priceCents),
      unitPriceCents: item.priceCents,
      stock: item.stock,
      lineTotal: formatCents(item.priceCents * item.quantity),
    })),
    totalQuantity: view.totalQuantity,
    total: formatCents(view.totalCents),
    totalCents: view.totalCents,
  };
}

function toToolFailure(failure: CartFailure): ToolFailure {
  return fail(failure.code, failure.message);
}

function fromCartResult(result: CartResult, onSuccess: (cart: CartView) => ToolResult): ToolResult {
  return result.ok ? onSuccess(result.cart) : toToolFailure(result.failure);
}

const emptyInput = z.object({});

export const getCartTool = defineTool({
  name: 'get_cart',
  description: [
    "Show the shopper's cart: each line with its quantity, unit price and line total, plus the cart total.",
    'Use it when the shopper asks what is in the cart, or before removing items so you know their ids.',
    'An empty cart is returned with no items and a total of $0.00.',
  ].join(' '),
  inputSchema: emptyInput,
  requiresConfirmation: false,
  run({ store, cartId }) {
    return succeed({ cart: presentCart(store.cart.view(cartId)) });
  },
});

const addInput = z.object({
  productId: z.string().min(1).max(100).describe('The product id from search_products.'),
  quantity: z
    .number()
    .int()
    .min(1)
    .max(MAX_UNITS)
    .optional()
    .describe(`How many to add, 1 to ${MAX_UNITS}. Default 1.`),
});

export const addToCartTool = defineTool({
  name: 'add_to_cart',
  description: [
    "Add one product to the shopper's cart. Give the product id and how many to add (default 1).",
    'Stock is checked: if there are not enough units, nothing is added and the failure says how many are in stock.',
    'Returns the updated cart. Find the id first with search_products when you do not have it.',
  ].join(' '),
  inputSchema: addInput,
  requiresConfirmation: false,
  run({ store, cartId }, input) {
    const quantity = input.quantity ?? 1;
    return fromCartResult(store.cart.add(cartId, input.productId, quantity), (cart) =>
      succeed({ added: { productId: input.productId, quantity }, cart: presentCart(cart) }),
    );
  },
});

const setQuantityInput = z.object({
  productId: z.string().min(1).max(100).describe('The product id.'),
  quantity: z
    .number()
    .int()
    .min(0)
    .max(MAX_UNITS)
    .describe(`The exact number to keep in the cart, 0 to ${MAX_UNITS}. Zero removes the product.`),
});

export const setQuantityTool = defineTool({
  name: 'set_quantity',
  description: [
    'Set the exact quantity of one product in the cart, for example "make it three". Zero removes the product.',
    'Stock is checked, and a quantity above stock is refused with the number in stock.',
    'Returns the updated cart.',
  ].join(' '),
  inputSchema: setQuantityInput,
  requiresConfirmation: false,
  run({ store, cartId }, input) {
    return fromCartResult(store.cart.setQuantity(cartId, input.productId, input.quantity), (cart) =>
      succeed({ productId: input.productId, quantity: input.quantity, cart: presentCart(cart) }),
    );
  },
});

const removeInput = z.object({
  productIds: z
    .array(z.string().min(1).max(100))
    .min(1)
    .max(MAX_REMOVALS)
    .describe(`The ids of the products to remove, 1 to ${MAX_REMOVALS}. Get them from get_cart.`),
});

export const removeFromCartTool = defineTool({
  name: 'remove_from_cart',
  description: [
    'Remove products from the cart by id, removing every unit of each. Use get_cart first to get the ids.',
    'Removing more than one product asks the shopper to confirm before anything is removed.',
    'Products that are not in the cart are listed as notInCart; the rest are removed.',
  ].join(' '),
  inputSchema: removeInput,
  requiresConfirmation: (input) => input.productIds.length > 1,
  run({ store, cartId }, input) {
    const removed: string[] = [];
    const notInCart: string[] = [];
    for (const productId of new Set(input.productIds)) {
      const result = store.cart.remove(cartId, productId);
      if (result.ok) removed.push(productId);
      else notInCart.push(productId);
    }
    if (removed.length === 0) {
      return fail('not_in_cart', 'None of those products are in the cart, so nothing was removed.');
    }
    return succeed({ removed, notInCart, cart: presentCart(store.cart.view(cartId)) });
  },
});

export const clearCartTool = defineTool({
  name: 'clear_cart',
  description: [
    'Empty the whole cart. This removes every product, so the shopper must confirm it first.',
    'Use it only when the shopper clearly asks to empty the cart, not to remove one product.',
  ].join(' '),
  inputSchema: emptyInput,
  requiresConfirmation: true,
  run({ store, cartId }) {
    const linesBefore = store.cart.view(cartId).items.length;
    return fromCartResult(store.cart.clear(cartId), (cart) =>
      succeed({ linesRemoved: linesBefore, cart: presentCart(cart) }),
    );
  },
});

import { z } from 'zod';
import {
  cartEnvelopeSchema,
  errorBodySchema,
  productListSchema,
  productSchema,
  type ApiCart,
  type Product,
} from './schemas';

const BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ProductFilters {
  readonly query?: string;
  readonly category?: string;
  readonly sort?: string;
  readonly maxPrice?: number;
}

export interface CartApi {
  getCart(cartId: string): Promise<ApiCart>;
  addItem(cartId: string, productId: string, quantity: number): Promise<ApiCart>;
  setQuantity(cartId: string, productId: string, quantity: number): Promise<ApiCart>;
  removeItem(cartId: string, productId: string): Promise<ApiCart>;
  clear(cartId: string): Promise<ApiCart>;
}

async function send<T extends z.ZodType>(
  path: string,
  schema: T,
  init: { method?: string; body?: unknown; cartId?: string } = {},
): Promise<z.output<T>> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (init.cartId) headers['X-Cart-Id'] = init.cartId;

  const response = await fetch(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  const body: unknown = text.length > 0 ? JSON.parse(text) : undefined;

  if (!response.ok) {
    const problem = errorBodySchema.safeParse(body);
    if (problem.success) {
      throw new ApiError(response.status, problem.data.error.code, problem.data.error.message);
    }
    throw new ApiError(response.status, 'http_error', `The request failed (status ${response.status}).`);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(
      response.status,
      'bad_response',
      'The server sent a response the app does not understand.',
    );
  }
  return parsed.data;
}

export function listProducts(filters: ProductFilters) {
  const params = new URLSearchParams();
  if (filters.query) params.set('query', filters.query);
  if (filters.category) params.set('category', filters.category);
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.maxPrice !== undefined) params.set('maxPrice', String(filters.maxPrice));
  const qs = params.toString();
  return send(`/products${qs ? `?${qs}` : ''}`, productListSchema);
}

export function getProduct(productId: string): Promise<Product> {
  return send(`/products/${encodeURIComponent(productId)}`, productSchema);
}

export const cartApi: CartApi = {
  async getCart(cartId) {
    return (await send('/cart', cartEnvelopeSchema, { cartId })).cart;
  },
  async addItem(cartId, productId, quantity) {
    const body = { productId, quantity };
    return (await send('/cart/items', cartEnvelopeSchema, { method: 'POST', body, cartId })).cart;
  },
  async setQuantity(cartId, productId, quantity) {
    const path = `/cart/items/${encodeURIComponent(productId)}`;
    return (await send(path, cartEnvelopeSchema, { method: 'PATCH', body: { quantity }, cartId })).cart;
  },
  async removeItem(cartId, productId) {
    const path = `/cart/items/${encodeURIComponent(productId)}`;
    return (await send(path, cartEnvelopeSchema, { method: 'DELETE', cartId })).cart;
  },
  async clear(cartId) {
    return (await send('/cart', cartEnvelopeSchema, { method: 'DELETE', cartId })).cart;
  },
};

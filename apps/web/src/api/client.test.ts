import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, cartApi, listProducts } from './client';

function respond(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === undefined ? '' : JSON.stringify(body), { status })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('API client', () => {
  it('rejects a cart response that is not the shape the app expects', async () => {
    respond(200, { cart: { items: 'not a list' } });
    await expect(cartApi.getCart('cart-test-0001')).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('turns a server error body into an ApiError with the server code and message', async () => {
    respond(409, { error: { code: 'cart_rule', message: 'Mug Warmer is sold out.' } });
    const attempt = cartApi.addItem('cart-test-0001', 'mug-warmer', 1);
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({
      status: 409,
      code: 'cart_rule',
      message: 'Mug Warmer is sold out.',
    });
  });

  it('sends only the filters that are set', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ total: 0, shown: 0, products: [] })),
    );
    vi.stubGlobal('fetch', fetchMock);
    await listProducts({ query: 'waterproof', maxPrice: 100 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/products?query=waterproof&maxPrice=100');
  });

  it('sends the cart id in a header rather than in the URL', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ cart: emptyCart() })));
    vi.stubGlobal('fetch', fetchMock);
    await cartApi.getCart('cart-test-0001');
    const init = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get('X-Cart-Id')).toBe('cart-test-0001');
  });
});

function emptyCart() {
  return { cartId: 'cart-test-0001', items: [], totalQuantity: 0, total: '$0.00', totalCents: 0 };
}

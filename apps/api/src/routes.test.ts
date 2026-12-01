import { describe, expect, it } from 'vitest';
import { createStore, type Store } from '@shop/store';
import { createApp } from './app';
import type { AssistantEvent } from './assistant/types';
import { createOfflineProvider } from './assistant/offline-provider';
import { loadConfig } from './config';
import { createLogger } from './logger';

const CART = { 'X-Cart-Id': 'cart-route-test-1', 'Content-Type': 'application/json' };

// The rate limiter reads the client address from the Node request, which app.request does not
// provide, so every test request carries a fixed address.
const NODE_ENV = {
  incoming: { socket: { remoteAddress: '198.51.100.7', remotePort: 4000, remoteFamily: 'IPv4' } },
};

function makeApp(overrides: Record<string, string> = {}) {
  const config = loadConfig({ WEB_DIST: '/no/such/folder', ...overrides });
  const store: Store = createStore();
  const app = createApp({ config, store, provider: createOfflineProvider(), logger: createLogger('silent') });
  const request = (path: string, init?: RequestInit) => app.request(path, init, NODE_ENV);
  return { app: { request }, store };
}

function json(body: unknown): RequestInit {
  return { method: 'POST', headers: CART, body: JSON.stringify(body) };
}

/** Reads a server-sent event body into its events, in order. */
async function readEvents(response: Response): Promise<AssistantEvent[]> {
  const blocks = (await response.text()).split('\n\n').filter((block) => block.trim().length > 0);
  return blocks.map((block) => {
    const data = block.split('\n').find((line) => line.startsWith('data: '));
    return JSON.parse(data?.slice('data: '.length) ?? '{}') as AssistantEvent;
  });
}

describe('catalogue routes', () => {
  it('lists products with filters, and reports the total', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/products?category=phone&sort=price_asc&limit=2');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { total: number; products: Array<{ id: string }> };
    expect(body.total).toBe(6);
    expect(body.products.map((p) => p.id)).toEqual(['zephyr-a10', 'nova-lite-3']);
  });

  it('rejects an unknown shelf with the problem named', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/products?category=garden');
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_input' } });
  });

  it('returns one product, or 404 for an id that does not exist', async () => {
    const { app } = makeApp();
    expect((await app.request('/api/products/mug-warmer')).status).toBe(200);
    expect((await app.request('/api/products/ghost')).status).toBe(404);
  });
});

describe('cart routes', () => {
  it('requires a cart id', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/cart');
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_cart_id' } });
  });

  it('adds, changes, removes and clears lines through the same tools the assistant uses', async () => {
    const { app } = makeApp();

    const added = await app.request('/api/cart/items', json({ productId: 'glide-mouse', quantity: 2 }));
    expect(added.status).toBe(201);

    const changed = await app.request('/api/cart/items/glide-mouse', {
      method: 'PATCH',
      headers: CART,
      body: JSON.stringify({ quantity: 3 }),
    });
    expect((await changed.json()) as { cart: { total: string } }).toMatchObject({
      cart: { total: '$87.00' },
    });

    const removed = await app.request('/api/cart/items/glide-mouse', { method: 'DELETE', headers: CART });
    expect(removed.status).toBe(200);

    await app.request('/api/cart/items', json({ productId: 'glide-mouse' }));
    const cleared = await app.request('/api/cart', { method: 'DELETE', headers: CART });
    expect(cleared.status).toBe(200);
    const cart = (await (await app.request('/api/cart', { headers: CART })).json()) as {
      cart: { items: unknown[] };
    };
    expect(cart.cart.items).toEqual([]);
  });

  it('answers 409 when stock does not allow the add', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/cart/items', json({ productId: 'mug-warmer' }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: 'cart_rule', message: 'Mug Warmer is sold out.' },
    });
  });

  it('refuses a body that is not valid JSON', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/cart/items', { method: 'POST', headers: CART, body: '{nope' });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_json' } });
  });
});

describe('request limits and headers', () => {
  it('refuses a body larger than the limit', async () => {
    const { app } = makeApp({ MAX_BODY_BYTES: '1024' });
    const response = await app.request('/api/cart/items', {
      method: 'POST',
      headers: { ...CART, 'Content-Length': '5000' },
      body: JSON.stringify({ productId: 'glide-mouse' }),
    });
    expect(response.status).toBe(413);
  });

  it('answers 429 with Retry-After once a client passes the per-minute limit', async () => {
    const { app } = makeApp({ RATE_LIMIT_PER_MINUTE: '2' });
    await app.request('/api/products');
    await app.request('/api/products');
    const response = await app.request('/api/products');
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).not.toBeNull();
  });

  it('allows the configured origin only, and sends security headers', async () => {
    const { app } = makeApp();
    const allowed = await app.request('/api/products', { headers: { Origin: 'http://localhost:5173' } });
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    const other = await app.request('/api/products', { headers: { Origin: 'https://evil.example' } });
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(allowed.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('answers health checks and unknown routes with JSON', async () => {
    const { app } = makeApp();
    expect(await (await app.request('/health')).json()).toEqual({ status: 'ok', provider: 'offline' });
    const missing = await app.request('/api/nothing-here');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: { code: 'not_found' } });
  });
});

describe('assistant route', () => {
  it('streams the assistant turn as events, ending with a cart update and a stop', async () => {
    const { app } = makeApp();
    const response = await app.request(
      '/api/assistant',
      json({ cartId: 'cart-route-test-1', message: 'add two of the cheapest phones' }),
    );
    expect(response.headers.get('Content-Type')).toContain('text/event-stream');
    const events = await readEvents(response);

    expect(events.filter((e) => e.type === 'tool').map((e) => e.type === 'tool' && e.name)).toEqual([
      'search_products',
      'add_to_cart',
    ]);
    expect(events.some((e) => e.type === 'cart')).toBe(true);
    expect(events.at(-1)).toEqual({ type: 'stop', reason: 'done' });
  });

  it('holds a clear, then runs it when the shopper confirms over HTTP', async () => {
    const { app, store } = makeApp();
    store.cart.add('cart-route-test-1', 'glide-mouse', 1);

    const first = await readEvents(
      await app.request('/api/assistant', json({ cartId: 'cart-route-test-1', message: 'clear my cart' })),
    );
    const confirm = first.find((e) => e.type === 'confirm');
    expect(confirm?.type === 'confirm' && confirm.name).toBe('clear_cart');
    expect(store.cart.view('cart-route-test-1').items).toHaveLength(1);

    const toolUseId = confirm?.type === 'confirm' ? confirm.toolUseId : '';
    const second = await readEvents(
      await app.request(
        '/api/assistant/confirm',
        json({ cartId: 'cart-route-test-1', toolUseId, approve: true }),
      ),
    );
    expect(second.some((e) => e.type === 'cart')).toBe(true);
    expect(store.cart.view('cart-route-test-1').items).toEqual([]);
  });

  it('answers 409 when asked to confirm and nothing is waiting', async () => {
    const { app } = makeApp();
    const response = await app.request(
      '/api/assistant/confirm',
      json({ cartId: 'cart-route-test-1', toolUseId: 'nothing', approve: true }),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'nothing_to_confirm' } });
  });

  it('refuses an empty message and a bad cart id before calling the model', async () => {
    const { app } = makeApp();
    const empty = await app.request('/api/assistant', json({ cartId: 'cart-route-test-1', message: '   ' }));
    expect(empty.status).toBe(400);
    const badCart = await app.request('/api/assistant', json({ cartId: 'x', message: 'hello' }));
    expect(badCart.status).toBe(400);
  });

  it('answers 429 once the daily spend cap is reached', async () => {
    const { app } = makeApp({ DAILY_SPEND_CAP_USD: '0' });
    const response = await app.request(
      '/api/assistant',
      json({ cartId: 'cart-route-test-1', message: 'what is in my cart' }),
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: { code: 'spend_cap' } });
  });
});

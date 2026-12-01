import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Store } from '@shop/store';
import { findTool, type ToolResult } from '@shop/tools';
import { HttpError } from '../errors';
import { parseCartId } from './cart-id';
import { respondWithTool } from './respond';

type Body = Record<string, unknown>;

async function readBody(c: Context): Promise<Body> {
  const body: unknown = await c.req.json();
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'invalid_body', 'The request body must be a JSON object.');
  }
  return body as Body;
}

// The shopper's own clicks use the same tools as the assistant, but skip the confirmation
// step: confirmation exists to check a model's decision, not a button the shopper pressed.
export function cartRoutes(store: Store) {
  const app = new Hono();
  const run = (c: Context, name: string, input: unknown): ToolResult => {
    const tool = findTool(name);
    if (!tool) throw new Error(`Tool ${name} is not registered`);
    return tool.execute({ store, cartId: parseCartId(c.req.header('x-cart-id')) }, input);
  };

  app.get('/', (c) => respondWithTool(c, run(c, 'get_cart', {})));

  app.post('/items', async (c) => {
    const body = await readBody(c);
    return respondWithTool(c, run(c, 'add_to_cart', body), 201);
  });

  app.patch('/items/:productId', async (c) => {
    const body = await readBody(c);
    return respondWithTool(c, run(c, 'set_quantity', { ...body, productId: c.req.param('productId') }));
  });

  app.delete('/items/:productId', (c) =>
    respondWithTool(c, run(c, 'remove_from_cart', { productIds: [c.req.param('productId')] })),
  );

  app.delete('/', (c) => respondWithTool(c, run(c, 'clear_cart', {})));

  return app;
}

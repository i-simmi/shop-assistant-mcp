import { Hono } from 'hono';
import type { Store } from '@shop/store';
import { findTool, type ToolResult } from '@shop/tools';
import { respondWithTool } from './respond';

function numberOrUndefined(value: string | undefined): number | undefined {
  return value === undefined ? undefined : Number(value);
}

// The catalogue tools never read the cart, so the cart id is left empty here.
export function productRoutes(store: Store) {
  const app = new Hono();
  const run = (name: string, input: unknown): ToolResult => {
    const tool = findTool(name);
    if (!tool) throw new Error(`Tool ${name} is not registered`);
    return tool.execute({ store, cartId: '' }, input);
  };

  app.get('/', (c) => {
    const query = c.req.query();
    const result = run('search_products', {
      query: query.query,
      category: query.category,
      tag: query.tag,
      minPrice: numberOrUndefined(query.minPrice),
      maxPrice: numberOrUndefined(query.maxPrice),
      sort: query.sort,
      limit: numberOrUndefined(query.limit),
    });
    return respondWithTool(c, result);
  });

  app.get('/:id', (c) => respondWithTool(c, run('get_product', { productId: c.req.param('id') })));

  return app;
}

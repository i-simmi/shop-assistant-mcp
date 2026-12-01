import { createStore, type Store } from '@shop/store';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineTool, type ToolContext } from './define';
import { TOOLS, findTool } from './registry';
import { toJsonSchema, type JsonSchemaObject } from './schema';
import { succeed, type ToolFailure, type ToolResult, type ToolSuccess } from './result';
import { z } from 'zod';

let store: Store;
let context: ToolContext;

beforeEach(() => {
  store = createStore();
  context = { store, cartId: 'test-cart' };
});

afterEach(() => store.close());

/** Runs a tool by name with raw input, through the same validating path the assistant and MCP use. */
function call(name: string, input: unknown = {}): ToolResult {
  const tool = findTool(name);
  if (!tool) throw new Error(`no tool named ${name}`);
  return tool.execute(context, input);
}

function succeeded(result: ToolResult): ToolSuccess {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return result as ToolSuccess;
}

function failed(result: ToolResult): ToolFailure {
  expect(result.ok, JSON.stringify(result)).toBe(false);
  return result as ToolFailure;
}

/** The cart lines from a successful cart-returning result. */
function cartItems(result: ToolResult): Array<{ productId: string; quantity: number }> {
  const data = succeeded(result).data;
  const cart = data.cart as { items: Array<{ productId: string; quantity: number }> };
  return cart.items;
}

describe('the registry', () => {
  it('offers the seven tools with unique names', () => {
    expect(TOOLS.map((tool) => tool.name)).toEqual([
      'search_products',
      'get_product',
      'get_cart',
      'add_to_cart',
      'set_quantity',
      'remove_from_cart',
      'clear_cart',
    ]);
    expect(new Set(TOOLS.map((tool) => tool.name)).size).toBe(TOOLS.length);
  });

  it('gives every tool a description written for a model, not a one-word label', () => {
    for (const tool of TOOLS) {
      expect(tool.description.length, tool.name).toBeGreaterThan(80);
    }
  });

  it('flags clear_cart and multi-item removal for confirmation, and nothing else', () => {
    expect(findTool('clear_cart')?.requiresConfirmationFor({})).toBe(true);
    expect(findTool('remove_from_cart')?.requiresConfirmationFor({ productIds: ['a', 'b'] })).toBe(true);
    expect(findTool('remove_from_cart')?.requiresConfirmationFor({ productIds: ['a'] })).toBe(false);
    expect(findTool('add_to_cart')?.requiresConfirmationFor({ productId: 'a' })).toBe(false);
    expect(findTool('search_products')?.requiresConfirmationFor({})).toBe(false);
  });

  it('does not ask for confirmation for input that will be refused anyway', () => {
    expect(findTool('remove_from_cart')?.requiresConfirmationFor({ productIds: 'not-a-list' })).toBe(false);
  });
});

/** Walks a JSON Schema tree and collects the keyword names it finds. */
function keywordsIn(node: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((child) => keywordsIn(child, found));
  else if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      found.add(key);
      keywordsIn(value, found);
    }
  }
  return found;
}

describe('JSON schema generated from the registry', () => {
  it('makes every tool an object with additionalProperties false and no $schema marker', () => {
    for (const tool of TOOLS) {
      const schema = toJsonSchema(tool);
      expect(schema.type, tool.name).toBe('object');
      expect(schema.additionalProperties, tool.name).toBe(false);
      expect(schema).not.toHaveProperty('$schema');
    }
  });

  it('removes length and number bounds from the model copy, so strict tool use accepts it', () => {
    for (const tool of TOOLS) {
      const keywords = keywordsIn(toJsonSchema(tool));
      for (const banned of [
        'minimum',
        'maximum',
        'exclusiveMinimum',
        'exclusiveMaximum',
        'maxItems',
        'minItems',
        'maxLength',
        'minLength',
      ]) {
        expect(keywords.has(banned), `${tool.name} still has ${banned}`).toBe(false);
      }
    }
  });

  it('lists only the required fields as required', () => {
    const add = toJsonSchema(findTool('add_to_cart')!) as JsonSchemaObject;
    expect(add.required).toEqual(['productId']);
    const remove = toJsonSchema(findTool('remove_from_cart')!) as JsonSchemaObject;
    expect(remove.required).toEqual(['productIds']);
  });

  it('turns the category list into an enum the model must choose from', () => {
    const search = toJsonSchema(findTool('search_products')!) as {
      properties: Record<string, { enum?: string[] }>;
    };
    expect(search.properties.category?.enum).toContain('phone');
    expect(search.properties.sort?.enum).toEqual(['relevance', 'price_asc', 'price_desc', 'name']);
  });
});

describe('the defineTool wrapper', () => {
  it('refuses input that fails the schema and never runs the handler', () => {
    let ran = false;
    const probe = defineTool({
      name: 'probe',
      description: 'A test tool that records whether it ran.',
      inputSchema: z.object({ count: z.number().int() }),
      requiresConfirmation: false,
      run: () => {
        ran = true;
        return succeed({});
      },
    });
    const result = failed(probe.execute(context, { count: 'three' }));
    expect(result.error.code).toBe('invalid_input');
    expect(result.error.message).toContain('count');
    expect(ran).toBe(false);
  });
});

describe('search_products', () => {
  it('returns matching products with prices as text and cents', () => {
    const data = succeeded(call('search_products', { query: 'waterproof', category: 'audio' })).data;
    const products = data.products as Array<{ id: string; price: string; priceCents: number }>;
    expect(products.map((p) => p.id)).toEqual(
      expect.arrayContaining(['wave-splash-speaker', 'trail-boom-speaker']),
    );
    expect(products[0]?.price).toMatch(/^\$\d+\.\d{2}$/);
    expect(typeof products[0]?.priceCents).toBe('number');
  });

  it('converts dollar bounds to cents for the search', () => {
    const data = succeeded(
      call('search_products', { tag: 'waterproof', maxPrice: 100, sort: 'price_asc' }),
    ).data;
    const products = data.products as Array<{ id: string }>;
    expect(products.map((p) => p.id)).toEqual(['dry-pouch-10l', 'aqua-swim-band', 'wave-splash-speaker']);
    expect(data.total).toBe(3);
  });

  it('returns an empty list, not an error, when nothing matches', () => {
    const data = succeeded(call('search_products', { query: 'submarine' })).data;
    expect(data).toEqual({ total: 0, shown: 0, products: [] });
  });

  it('refuses a price range whose minimum is above its maximum', () => {
    const result = failed(call('search_products', { minPrice: 500, maxPrice: 100 }));
    expect(result.error.code).toBe('invalid_range');
  });

  it('refuses a shelf that does not exist, with the input problem named', () => {
    const result = failed(call('search_products', { category: 'garden' }));
    expect(result.error.code).toBe('invalid_input');
    expect(result.error.message).toContain('category');
  });

  it('refuses a limit above the maximum', () => {
    const result = failed(call('search_products', { limit: 500 }));
    expect(result.error.code).toBe('invalid_input');
  });
});

describe('get_product', () => {
  it('returns one product with its stock', () => {
    const data = succeeded(call('get_product', { productId: 'mug-warmer' })).data;
    expect(data.product).toMatchObject({ id: 'mug-warmer', stock: 0, inStock: false, price: '$24.00' });
  });

  it('returns unknown_product with a message that points to search', () => {
    const result = failed(call('get_product', { productId: 'nope' }));
    expect(result.error).toEqual({
      code: 'unknown_product',
      message: 'No product has the id "nope". Search the catalogue for the right id.',
    });
  });
});

describe('the cart tools', () => {
  it('reports an empty cart with a zero total', () => {
    const data = succeeded(call('get_cart')).data;
    expect(data.cart).toMatchObject({ items: [], total: '$0.00', totalCents: 0 });
  });

  it('adds one unit by default and reports the new cart', () => {
    const result = call('add_to_cart', { productId: 'glide-mouse' });
    expect(cartItems(result)).toEqual([expect.objectContaining({ productId: 'glide-mouse', quantity: 1 })]);
  });

  it('adds the number asked for and prices the line', () => {
    const data = succeeded(call('add_to_cart', { productId: 'nova-lite-3', quantity: 2 })).data;
    expect(data.cart).toMatchObject({ total: '$398.00', totalQuantity: 2 });
  });

  it('refuses to add more than the stock, and says how many are in stock', () => {
    const result = failed(call('add_to_cart', { productId: 'zephyr-fold', quantity: 5 }));
    expect(result.error).toEqual({
      code: 'cart_rule',
      message: 'Only 2 of Zephyr Fold are in stock, so 5 cannot be added.',
    });
  });

  it('refuses a sold-out product', () => {
    expect(failed(call('add_to_cart', { productId: 'aurora-mini' })).error.message).toBe(
      'Aurora Mini is sold out.',
    );
  });

  it('refuses an unknown product id from add_to_cart', () => {
    expect(failed(call('add_to_cart', { productId: 'ghost' })).error.code).toBe('unknown_product');
  });

  it('refuses a quantity above the per-call limit before any stock check', () => {
    const result = failed(call('add_to_cart', { productId: 'glide-mouse', quantity: 21 }));
    expect(result.error.code).toBe('invalid_input');
  });

  it('sets an exact quantity, and zero removes the product', () => {
    call('add_to_cart', { productId: 'glide-mouse', quantity: 1 });
    expect(cartItems(call('set_quantity', { productId: 'glide-mouse', quantity: 4 }))[0]?.quantity).toBe(4);
    expect(cartItems(call('set_quantity', { productId: 'glide-mouse', quantity: 0 }))).toEqual([]);
  });

  it('refuses a set_quantity above stock', () => {
    const result = failed(call('set_quantity', { productId: 'lumen-book-16', quantity: 4 }));
    expect(result.error.code).toBe('cart_rule');
  });

  it('removes several products, and lists any that were not in the cart', () => {
    call('add_to_cart', { productId: 'glide-mouse' });
    call('add_to_cart', { productId: 'lumen-book-14' });
    const data = succeeded(call('remove_from_cart', { productIds: ['glide-mouse', 'pulse-watch'] })).data;
    expect(data).toMatchObject({ removed: ['glide-mouse'], notInCart: ['pulse-watch'] });
    expect(cartItems(call('get_cart'))).toEqual([expect.objectContaining({ productId: 'lumen-book-14' })]);
  });

  it('returns not_in_cart when none of the products are in the cart', () => {
    const result = failed(call('remove_from_cart', { productIds: ['glide-mouse'] }));
    expect(result.error.code).toBe('not_in_cart');
  });

  it('rejects an empty removal list at the schema', () => {
    expect(failed(call('remove_from_cart', { productIds: [] })).error.code).toBe('invalid_input');
  });

  it('clears the cart and reports how many lines went', () => {
    call('add_to_cart', { productId: 'glide-mouse' });
    call('add_to_cart', { productId: 'lumen-book-14' });
    const data = succeeded(call('clear_cart')).data;
    expect(data.linesRemoved).toBe(2);
    expect(cartItems(call('get_cart'))).toEqual([]);
  });
});

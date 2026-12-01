import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { createStore, type Store } from '@shop/store';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createShopServer } from './server';

const CART = 'mcp-test-cart-1';

let store: Store;
let client: Client;

beforeEach(async () => {
  store = createStore();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createShopServer(store, CART).connect(serverSide);
  client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientSide);
});

afterEach(async () => {
  await client.close();
  store.close();
});

/** Calls a tool and parses the answer with the SDK schema, so the tests see a plain CallToolResult. */
async function callTool(params: {
  name: string;
  arguments?: Record<string, unknown>;
}): Promise<CallToolResult> {
  return CallToolResultSchema.parse(await client.callTool(params));
}

/** The text of the first content block of a tool result. */
function textOf(result: CallToolResult): string {
  const [block] = result.content;
  return block?.type === 'text' ? block.text : '';
}

describe('MCP server', () => {
  it('lists every registry tool with an object input schema', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'search_products',
      'get_product',
      'get_cart',
      'add_to_cart',
      'set_quantity',
      'remove_from_cart',
      'clear_cart',
    ]);
    for (const tool of tools) {
      expect(tool.inputSchema.type, tool.name).toBe('object');
    }
  });

  it('offers a confirm argument only on tools that can ask for confirmation', async () => {
    const { tools } = await client.listTools();
    const byName = new Map(tools.map((tool) => [tool.name, tool]));
    expect(byName.get('clear_cart')?.inputSchema.properties).toHaveProperty('confirm');
    expect(byName.get('remove_from_cart')?.inputSchema.properties).toHaveProperty('confirm');
    expect(byName.get('get_product')?.inputSchema.properties).not.toHaveProperty('confirm');
  });

  it('searches the catalogue and returns the matches as JSON text', async () => {
    const result = await callTool({
      name: 'search_products',
      arguments: { query: 'waterproof', maxPrice: 100, sort: 'price_asc' },
    });
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result))).toMatchObject({ total: 3 });
  });

  it('returns a readable error result, not a protocol error, for a business failure', async () => {
    const result = await callTool({ name: 'add_to_cart', arguments: { productId: 'ghost' } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/^unknown_product: No product has the id "ghost"/);
  });

  it('refuses arguments that break the schema before the tool runs', async () => {
    const result = await callTool({
      name: 'add_to_cart',
      arguments: { productId: 'glide-mouse', quantity: 99 },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Input validation');
    expect(store.cart.view(CART).items).toEqual([]);
  });

  it('holds a clear until the client repeats it with confirm, then empties the cart', async () => {
    store.cart.add(CART, 'glide-mouse', 1);

    const held = await callTool({ name: 'clear_cart', arguments: {} });
    expect(textOf(held)).toContain('confirm set to true');
    expect(store.cart.view(CART).items).toHaveLength(1);

    const confirmed = await callTool({ name: 'clear_cart', arguments: { confirm: true } });
    expect(confirmed.isError).toBeFalsy();
    expect(store.cart.view(CART).items).toEqual([]);
  });

  it('changes the same cart the REST API and the assistant use', async () => {
    await callTool({ name: 'add_to_cart', arguments: { productId: 'lumen-book-14', quantity: 1 } });
    expect(store.cart.view(CART).items.map((item) => item.productId)).toEqual(['lumen-book-14']);
  });

  it('serves the catalogue as a resource', async () => {
    const resource = await client.readResource({ uri: 'shop://catalogue' });
    const [content] = resource.contents;
    const products = JSON.parse(content && 'text' in content ? content.text : '[]') as unknown[];
    expect(products).toHaveLength(store.catalogue.size);
  });
});

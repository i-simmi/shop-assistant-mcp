import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createStore, type Store } from '@shop/store';
import pino from 'pino';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHttpServer } from './http';
import type { Server } from 'node:http';

let store: Store;
let server: Server;
let url: URL;
const clients: Client[] = [];

beforeEach(async () => {
  store = createStore();
  server = createHttpServer(store, pino({ level: 'silent' }));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  url = new URL(`http://127.0.0.1:${port}/mcp`);
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  store.close();
});

async function connect(): Promise<Client> {
  const client = new Client({ name: 'http-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(url));
  clients.push(client);
  return client;
}

describe('streamable HTTP transport', () => {
  it('serves the tools to a client over HTTP', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(7);

    const result = await client.callTool({ name: 'get_cart', arguments: {} });
    expect(result.isError).toBeFalsy();
  });

  it('gives each connected client its own cart', async () => {
    const first = await connect();
    const second = await connect();
    await first.callTool({ name: 'add_to_cart', arguments: { productId: 'glide-mouse', quantity: 1 } });

    const firstCart = await first.callTool({ name: 'get_cart', arguments: {} });
    const secondCart = await second.callTool({ name: 'get_cart', arguments: {} });
    expect(JSON.stringify(firstCart)).toContain('glide-mouse');
    expect(JSON.stringify(secondCart)).not.toContain('glide-mouse');
  });

  it('refuses a request that has no session and is not an initialise call', async () => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(response.status).toBe(400);
  });
});

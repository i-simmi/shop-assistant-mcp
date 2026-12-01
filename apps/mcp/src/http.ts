import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import type { Store } from '@shop/store';
import type { Logger } from 'pino';
import { createShopServer } from './server';

const MAX_BODY_BYTES = 64 * 1024;
const ENDPOINT = '/mcp';

interface Session {
  readonly transport: StreamableHTTPServerTransport;
}

// Streamable HTTP keeps one server and one transport per MCP session. Each session gets its own
// cart, so two clients connected at once do not share a cart by accident.
export function createHttpServer(store: Store, logger: Logger): Server {
  const sessions = new Map<string, Session>();

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.url !== ENDPOINT) {
      res.writeHead(404).end();
      return;
    }
    const body = req.method === 'POST' ? await readJson(req) : undefined;
    const header = req.headers['mcp-session-id'];
    const existing = typeof header === 'string' ? sessions.get(header) : undefined;

    if (existing) {
      await existing.transport.handleRequest(req, res, body);
      return;
    }
    if (req.method === 'POST' && isInitializeRequest(body)) {
      await start(req, res, body);
      return;
    }
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'No valid session.' }, id: null }),
    );
  }

  async function start(req: IncomingMessage, res: ServerResponse, body: unknown): Promise<void> {
    const cartId = `mcp-${randomUUID()}`;
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sessionId) => {
        sessions.set(sessionId, { transport });
        logger.info({ sessionId }, 'mcp session started');
      },
    });
    transport.onclose = () => {
      if (transport.sessionId) sessions.delete(transport.sessionId);
    };
    await createShopServer(store, cartId).connect(transport);
    await transport.handleRequest(req, res, body);
  }

  return createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      logger.error({ err: error }, 'mcp request failed');
      if (!res.headersSent) res.writeHead(500).end();
    });
  });
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) {
      throw new Error('MCP request body is too large');
    }
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text.length === 0 ? undefined : JSON.parse(text);
}

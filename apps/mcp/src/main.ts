import pino from 'pino';
import { createStore } from '@shop/store';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createHttpServer } from './http';
import { createShopServer } from './server';

const envSchema = z.object({
  DATABASE_PATH: z.string().min(1).default('./data/shop.sqlite'),
  MCP_CART_ID: z
    .string()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, 'use 8 to 64 letters, digits, hyphens or underscores')
    .default('stdio-shopper'),
  MCP_HOST: z.string().min(1).default('127.0.0.1'),
  MCP_PORT: z.coerce.number().int().min(1).max(65535).default(8790),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

function main(): void {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    process.stderr.write(`Invalid configuration:\n${problems.join('\n')}\n`);
    process.exit(1);
  }
  const config = parsed.data;

  // Standard output carries the MCP protocol over stdio, so logs must go to standard error.
  const logger = pino({ level: config.LOG_LEVEL, base: { service: 'shop-mcp' } }, pino.destination(2));
  const store = createStore({ databasePath: config.DATABASE_PATH });

  if (process.argv.includes('--http')) {
    const httpServer = createHttpServer(store, logger);
    httpServer.listen(config.MCP_PORT, config.MCP_HOST, () => {
      logger.info({ port: config.MCP_PORT, host: config.MCP_HOST }, 'streamable http listening');
    });
    const shutdown = () => {
      httpServer.close(() => store.close());
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
    return;
  }

  const server = createShopServer(store, config.MCP_CART_ID);
  server.connect(new StdioServerTransport()).catch((error: unknown) => {
    logger.error({ err: error }, 'stdio transport failed');
    process.exitCode = 1;
  });
  process.stdin.once('end', () => {
    store.close();
  });
}

main();

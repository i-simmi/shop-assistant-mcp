import { existsSync } from 'node:fs';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import type { Store } from '@shop/store';
import { createAssistant } from './assistant/agent';
import type { ModelProvider } from './assistant/types';
import { createSessionStore } from './assistant/session-store';
import type { Config } from './config';
import { createRateLimiter } from './guards/rate-limit';
import { createSpendCap } from './guards/spend-cap';
import type { Logger } from './logger';
import { accessLog, errorHandler, notFound, rateLimit } from './middleware';
import { assistantRoutes } from './routes/assistant';
import { cartRoutes } from './routes/cart';
import { productRoutes } from './routes/products';

export interface AppDeps {
  readonly config: Config;
  readonly store: Store;
  readonly provider: ModelProvider;
  readonly logger: Logger;
}

export function createApp({ config, store, provider, logger }: AppDeps) {
  const sessions = createSessionStore({ maxTurns: config.MAX_HISTORY_TURNS });
  const spend = createSpendCap({ capUsd: config.DAILY_SPEND_CAP_USD });
  const assistant = createAssistant({
    store,
    provider,
    sessions,
    spend,
    maxToolTurns: config.MAX_TOOL_TURNS,
    logger,
  });
  const limiter = createRateLimiter({ limit: config.RATE_LIMIT_PER_MINUTE, windowMs: 60_000 });

  const app = new Hono();
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(secureHeaders());
  app.use(
    '/api/*',
    cors({
      origin: config.CORS_ORIGINS,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowHeaders: ['Content-Type', 'X-Cart-Id'],
    }),
  );
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: config.MAX_BODY_BYTES,
      onError: (c) =>
        c.json({ error: { code: 'body_too_large', message: 'The request body is too large.' } }, 413),
    }),
  );
  app.use('/api/*', rateLimit(limiter));

  app.get('/health', (c) => c.json({ status: 'ok', provider: provider.name }));
  app.route('/api/products', productRoutes(store));
  app.route('/api/cart', cartRoutes(store));
  app.route(
    '/api/assistant',
    assistantRoutes({
      assistant,
      sessions,
      spend,
      logger,
      maxMessageChars: config.MAX_MESSAGE_CHARS,
    }),
  );

  // The built storefront is served from the same origin, so a Docker image needs one port.
  if (existsSync(config.WEB_DIST)) {
    app.use('/*', serveStatic({ root: config.WEB_DIST }));
    app.get('*', serveStatic({ root: config.WEB_DIST, path: 'index.html' }));
  }

  app.onError(errorHandler(logger));
  app.notFound(notFound);
  return app;
}

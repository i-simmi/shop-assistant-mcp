import { serve } from '@hono/node-server';
import { createStore } from '@shop/store';
import { createApp } from './app';
import { createClaudeProvider } from './assistant/claude-provider';
import { createOfflineProvider } from './assistant/offline-provider';
import { ConfigError, loadConfig, type Config } from './config';
import { createLogger } from './logger';
import type { ModelProvider } from './assistant/types';

const SHUTDOWN_GRACE_MS = 10_000;

function chooseProvider(config: Config): ModelProvider {
  if (config.ANTHROPIC_API_KEY) {
    return createClaudeProvider({
      apiKey: config.ANTHROPIC_API_KEY,
      model: config.ANTHROPIC_MODEL,
      timeoutMs: config.MODEL_TIMEOUT_MS,
    });
  }
  return createOfflineProvider();
}

function start(): void {
  let config: Config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  }

  const logger = createLogger(config.LOG_LEVEL);
  const store = createStore({ databasePath: config.DATABASE_PATH });
  const provider = chooseProvider(config);
  const app = createApp({ config, store, provider, logger });

  const server = serve({ fetch: app.fetch, port: config.PORT, hostname: config.HOST }, (address) => {
    logger.info({ address: `${address.address}:${address.port}`, provider: provider.name }, 'listening');
  });

  const shutdown = (signal: NodeJS.Signals) => {
    logger.info({ signal }, 'shutting down');
    server.close(() => {
      store.close();
      logger.info('stopped');
    });
    setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

start();

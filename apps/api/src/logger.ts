import pino from 'pino';

export type Logger = pino.Logger;

// Logs go to stdout as JSON in production. Tests pass level "silent" through createLogger.
export function createLogger(level: string): Logger {
  return pino({ level, base: { service: 'shop-api' } });
}

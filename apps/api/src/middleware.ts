import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context, ErrorHandler, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { HttpError } from './errors';
import type { Logger } from './logger';
import type { RateLimiter } from './guards/rate-limit';
import { ModelUnavailableError } from './assistant/claude-provider';

export function accessLog(logger: Logger): MiddlewareHandler {
  return async (c, next) => {
    const started = performance.now();
    await next();
    logger.info(
      {
        requestId: c.get('requestId'),
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        ms: Math.round(performance.now() - started),
      },
      'request',
    );
  };
}

export function rateLimit(limiter: RateLimiter): MiddlewareHandler {
  return async (c, next) => {
    const address = getConnInfo(c).remote.address ?? 'unknown';
    const decision = limiter.take(address);
    if (!decision.allowed) {
      c.header('Retry-After', String(decision.retryAfterSeconds));
      return c.json(
        { error: { code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' } },
        429,
      );
    }
    await next();
  };
}

export function errorHandler(logger: Logger): ErrorHandler {
  return (error, c) => {
    if (error instanceof HttpError) {
      return c.json({ error: { code: error.code, message: error.message } }, error.status);
    }
    if (error instanceof HTTPException) {
      return error.getResponse();
    }
    if (error instanceof SyntaxError) {
      return c.json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } }, 400);
    }
    if (error instanceof ModelUnavailableError) {
      logger.warn({ requestId: c.get('requestId'), err: error }, 'model call failed');
      return c.json(
        { error: { code: 'model_unavailable', message: 'The assistant is unavailable right now.' } },
        503,
      );
    }
    logger.error({ requestId: c.get('requestId'), err: error }, 'unhandled error');
    return c.json({ error: { code: 'internal_error', message: 'Something went wrong.' } }, 500);
  };
}

export function notFound(c: Context) {
  return c.json(
    { error: { code: 'not_found', message: `No route for ${c.req.method} ${c.req.path}.` } },
    404,
  );
}

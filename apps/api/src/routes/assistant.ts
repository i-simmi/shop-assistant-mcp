import { Hono } from 'hono';
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { HttpError } from '../errors';
import type { Logger } from '../logger';
import type { SpendCap } from '../guards/spend-cap';
import type { Assistant, Emit } from '../assistant/agent';
import { ModelUnavailableError } from '../assistant/claude-provider';
import type { Session, SessionStore } from '../assistant/session-store';
import type { AssistantEvent } from '../assistant/types';
import { parseCartId } from './cart-id';

export interface AssistantRouteDeps {
  readonly assistant: Assistant;
  readonly sessions: SessionStore;
  readonly spend: SpendCap;
  readonly logger: Logger;
  readonly maxMessageChars: number;
}

type Body = Record<string, unknown>;

async function readBody(c: Context): Promise<Body> {
  const body: unknown = await c.req.json();
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'invalid_body', 'The request body must be a JSON object.');
  }
  return body as Body;
}

export function assistantRoutes(deps: AssistantRouteDeps) {
  const app = new Hono();

  function acquire(cartId: string, expectPending: boolean): Session {
    if (deps.spend.isExhausted()) {
      throw new HttpError(
        429,
        'spend_cap',
        'The daily spend limit for the assistant has been reached. Try again tomorrow.',
      );
    }
    const session = deps.sessions.begin(cartId);
    if (!session) {
      throw new HttpError(409, 'busy', 'The assistant is still answering the previous message.');
    }
    const hasPending = session.pending !== null;
    if (hasPending !== expectPending) {
      deps.sessions.end(session);
      throw new HttpError(
        409,
        hasPending ? 'awaiting_confirmation' : 'nothing_to_confirm',
        hasPending
          ? 'Confirm or decline the pending action before sending a new message.'
          : 'There is no action waiting for confirmation.',
      );
    }
    return session;
  }

  // Events are written in the order they were emitted; the browser sees them as they happen.
  function stream(c: Context, session: Session, run: (emit: Emit, signal: AbortSignal) => Promise<void>) {
    return streamSSE(c, async (sse) => {
      let writes: Promise<void> = Promise.resolve();
      const emit: Emit = (event: AssistantEvent) => {
        writes = writes.then(() => sse.writeSSE({ event: event.type, data: JSON.stringify(event) }));
      };
      try {
        await run(emit, c.req.raw.signal);
      } catch (error) {
        reportFailure(error, emit, c.req.raw.signal, deps.logger);
      } finally {
        await writes.catch(() => undefined);
        deps.sessions.end(session);
      }
    });
  }

  app.post('/', async (c) => {
    const body = await readBody(c);
    const cartId = parseCartId(typeof body.cartId === 'string' ? body.cartId : undefined);
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (message.length === 0 || message.length > deps.maxMessageChars) {
      throw new HttpError(
        400,
        'invalid_message',
        `The message must be 1 to ${deps.maxMessageChars} characters.`,
      );
    }
    const session = acquire(cartId, false);
    return stream(c, session, (emit, signal) => deps.assistant.sendMessage(session, message, emit, signal));
  });

  app.post('/confirm', async (c) => {
    const body = await readBody(c);
    const cartId = parseCartId(typeof body.cartId === 'string' ? body.cartId : undefined);
    const toolUseId = typeof body.toolUseId === 'string' ? body.toolUseId : '';
    if (typeof body.approve !== 'boolean') {
      throw new HttpError(400, 'invalid_body', 'approve must be true or false.');
    }
    const approve = body.approve;
    const session = acquire(cartId, true);
    if (!session.pending?.awaiting.has(toolUseId)) {
      deps.sessions.end(session);
      throw new HttpError(
        404,
        'no_pending_action',
        'There is no action waiting for confirmation with that id.',
      );
    }
    return stream(c, session, (emit, signal) =>
      deps.assistant.resolveConfirmation(session, toolUseId, approve, emit, signal),
    );
  });

  return app;
}

function reportFailure(error: unknown, emit: Emit, signal: AbortSignal, logger: Logger): void {
  if (signal.aborted) {
    logger.info('client disconnected during an assistant turn');
    return;
  }
  if (error instanceof ModelUnavailableError) {
    logger.warn({ err: error }, 'model call failed during a turn');
    emit({
      type: 'error',
      code: 'model_unavailable',
      message: 'The assistant is unavailable right now. Try again.',
    });
    return;
  }
  logger.error({ err: error }, 'assistant turn failed');
  emit({ type: 'error', code: 'internal_error', message: 'Something went wrong. Try again.' });
}

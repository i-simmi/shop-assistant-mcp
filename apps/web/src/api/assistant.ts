import { ApiError } from './client';
import { errorBodySchema, assistantEventSchema, type AssistantEvent } from './schemas';
import { readEvents } from './sse';

export type EventHandler = (event: AssistantEvent) => void;

export interface AssistantApi {
  send(cartId: string, message: string, onEvent: EventHandler, signal: AbortSignal): Promise<void>;
  confirm(
    cartId: string,
    toolUseId: string,
    approve: boolean,
    onEvent: EventHandler,
    signal: AbortSignal,
  ): Promise<void>;
}

async function stream(
  path: string,
  body: unknown,
  onEvent: EventHandler,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const text = await response.text();
    const problem = errorBodySchema.safeParse(text.length > 0 ? JSON.parse(text) : undefined);
    const message = problem.success
      ? problem.data.error.message
      : `The request failed (status ${response.status}).`;
    throw new ApiError(response.status, problem.success ? problem.data.error.code : 'http_error', message);
  }
  if (!response.body) {
    throw new ApiError(response.status, 'no_stream', 'The assistant did not send a reply.');
  }
  await readEvents(response.body, (data) => {
    const parsed = assistantEventSchema.safeParse(JSON.parse(data));
    // An unknown event type is skipped, so the server can add events without breaking an older page.
    if (parsed.success) onEvent(parsed.data);
  });
}

export const assistantApi: AssistantApi = {
  send: (cartId, message, onEvent, signal) => stream('/assistant', { cartId, message }, onEvent, signal),
  confirm: (cartId, toolUseId, approve, onEvent, signal) =>
    stream('/assistant/confirm', { cartId, toolUseId, approve }, onEvent, signal),
};

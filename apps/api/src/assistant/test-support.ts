import { expect } from 'vitest';
import { createStore } from '@shop/store';
import { createSpendCap } from '../guards/spend-cap';
import { createLogger } from '../logger';
import { createAssistant, type Assistant } from './agent';
import { createOfflineProvider } from './offline-provider';
import { createSessionStore, type Session } from './session-store';
import type { AssistantEvent, ContentBlock, ModelProvider, ModelRequest, ModelTurn } from './types';

export const CART_ID = 'test-cart-1';

export function toolUse(id: string, name: string, input: unknown): ContentBlock {
  return { type: 'tool_use', id, name, input, caller: { type: 'direct' } };
}

export function text(value: string): ContentBlock {
  return { type: 'text', text: value, citations: null };
}

interface Scripted {
  readonly content: ContentBlock[];
  readonly stopReason?: ModelTurn['stopReason'];
}

export interface ScriptedProvider extends ModelProvider {
  readonly requests: ModelRequest[];
}

// A fake model that replays fixed replies, one per call, and records what it was sent.
export function scriptedProvider(replies: Scripted[]): ScriptedProvider {
  const requests: ModelRequest[] = [];
  let next = 0;
  return {
    name: 'offline',
    requests,
    estimateCostUsd: (input, output) => (input + output) * 0.000001,
    async turn(request) {
      requests.push({ ...request, messages: [...request.messages] });
      const reply = replies[next];
      next += 1;
      if (!reply) throw new Error('the scripted model has no more replies');
      for (const block of reply.content) {
        if (block.type === 'text') request.onText(block.text);
      }
      return {
        content: reply.content,
        stopReason:
          reply.stopReason ?? (reply.content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn'),
        inputTokens: 100,
        outputTokens: 50,
      };
    },
  };
}

export interface Harness {
  readonly store: ReturnType<typeof createStore>;
  readonly assistant: Assistant;
  readonly session: Session;
  readonly sessions: ReturnType<typeof createSessionStore>;
  readonly spend: ReturnType<typeof createSpendCap>;
  readonly events: AssistantEvent[];
  readonly emit: (event: AssistantEvent) => void;
  readonly signal: AbortSignal;
}

export function harness(
  options: { provider?: ModelProvider; maxToolTurns?: number; capUsd?: number } = {},
): Harness {
  const store = createStore();
  const sessions = createSessionStore({ maxTurns: 20 });
  const spend = createSpendCap({ capUsd: options.capUsd ?? 10 });
  const assistant = createAssistant({
    store,
    provider: options.provider ?? createOfflineProvider(),
    sessions,
    spend,
    maxToolTurns: options.maxToolTurns ?? 6,
    logger: createLogger('silent'),
  });
  const session = sessions.begin(CART_ID);
  if (!session) throw new Error('the test session is busy');
  const events: AssistantEvent[] = [];
  return {
    store,
    assistant,
    session,
    sessions,
    spend,
    events,
    emit: (event) => events.push(event),
    signal: new AbortController().signal,
  };
}

export function stopReasons(events: readonly AssistantEvent[]): string[] {
  return events.flatMap((event) => (event.type === 'stop' ? [event.reason] : []));
}

export function eventsOfType<T extends AssistantEvent['type']>(
  events: readonly AssistantEvent[],
  type: T,
): Extract<AssistantEvent, { type: T }>[] {
  return events.filter((event): event is Extract<AssistantEvent, { type: T }> => event.type === type);
}

export function expectToolResult(
  messages: ModelRequest['messages'],
  toolUseId: string,
): { is_error?: boolean; content: string } {
  for (const message of messages) {
    if (typeof message.content === 'string') continue;
    for (const block of message.content) {
      if (
        block.type === 'tool_result' &&
        block.tool_use_id === toolUseId &&
        typeof block.content === 'string'
      ) {
        return { is_error: block.is_error, content: block.content };
      }
    }
  }
  expect.fail(`no tool result for ${toolUseId}`);
}

// The tool loop. It runs on the Messages API, and every tool call runs here, against this
// process's store, so the shopper's cart is changed in the same place the REST routes change it.
import { HttpError } from '../errors';
import type { SpendCap } from '../guards/spend-cap';
import type { Logger } from '../logger';
import {
  fail,
  findTool,
  toJsonSchema,
  TOOLS,
  type RegisteredTool,
  type ToolContext,
  type ToolResult,
} from '@shop/tools';
import type { Store } from '@shop/store';
import type { Session, SessionStore } from './session-store';
import { SYSTEM_PROMPT } from './system-prompt';
import type {
  AssistantEvent,
  ContentBlock,
  ModelProvider,
  StopReason,
  ToolResultBlock,
  ToolSpec,
  ToolUseBlock,
} from './types';

export type Emit = (event: AssistantEvent) => void;

export interface AssistantDeps {
  readonly store: Store;
  readonly provider: ModelProvider;
  readonly sessions: SessionStore;
  readonly spend: SpendCap;
  readonly maxToolTurns: number;
  readonly logger: Logger;
}

// Built once from the registry, so the model sees exactly the tools the server can run.
export const TOOL_SPECS: readonly ToolSpec[] = TOOLS.map((tool) => ({
  name: tool.name,
  description: tool.description,
  input_schema: toJsonSchema(tool) as ToolSpec['input_schema'],
  strict: true,
}));

interface RunContext {
  readonly deps: AssistantDeps;
  readonly session: Session;
  readonly toolContext: ToolContext;
  readonly emit: Emit;
  readonly signal: AbortSignal;
  readonly usage: { inputTokens: number; outputTokens: number; costUsd: number };
}

export interface Assistant {
  sendMessage(session: Session, text: string, emit: Emit, signal: AbortSignal): Promise<void>;
  resolveConfirmation(
    session: Session,
    toolUseId: string,
    approve: boolean,
    emit: Emit,
    signal: AbortSignal,
  ): Promise<void>;
}

export function createAssistant(deps: AssistantDeps): Assistant {
  const context = (session: Session, emit: Emit, signal: AbortSignal): RunContext => ({
    deps,
    session,
    toolContext: { store: deps.store, cartId: session.cartId },
    emit,
    signal,
    usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
  });

  return {
    async sendMessage(session, text, emit, signal) {
      const ctx = context(session, emit, signal);
      deps.sessions.trim(session);
      session.messages.push({ role: 'user', content: text });
      await loop(ctx);
    },

    async resolveConfirmation(session, toolUseId, approve, emit, signal) {
      const ctx = context(session, emit, signal);
      const pending = session.pending;
      const use = pending?.toolUses.find((candidate) => candidate.id === toolUseId);
      if (!pending || !use || !pending.awaiting.has(toolUseId)) {
        throw new HttpError(
          404,
          'no_pending_action',
          'There is no action waiting for confirmation with that id.',
        );
      }
      const tool = findTool(use.name);
      pending.awaiting.delete(toolUseId);

      if (approve && tool) {
        pending.results.set(toolUseId, runTool(ctx, use.id, tool, use.input));
      } else {
        const declined = fail('cart_rule', 'The shopper declined this action, so nothing was changed.');
        pending.results.set(toolUseId, toResultBlock(use.id, declined));
      }

      if (pending.awaiting.size > 0) {
        finish(ctx, 'awaiting_confirmation');
        return;
      }
      session.pending = null;
      session.messages.push({ role: 'user', content: resultsInOrder(pending.toolUses, pending.results) });
      await loop(ctx);
    },
  };
}

// One pass of the loop: ask the model, run its tools, feed the results back, until it stops or
// asks for something the shopper must confirm.
async function loop(ctx: RunContext): Promise<void> {
  const { deps, session } = ctx;
  for (let turn = 1; turn <= deps.maxToolTurns; turn += 1) {
    if (deps.spend.isExhausted()) {
      finish(ctx, 'spend_cap');
      return;
    }

    const reply = await deps.provider.turn({
      system: SYSTEM_PROMPT,
      messages: session.messages,
      tools: TOOL_SPECS,
      signal: ctx.signal,
      onText: (delta) => ctx.emit({ type: 'text', delta }),
    });
    recordUsage(ctx, reply.inputTokens, reply.outputTokens);
    session.messages.push({ role: 'assistant', content: [...reply.content] });

    // A refusal or a cut-off reply can hold a tool call that is incomplete, so none of its tools run.
    if (reply.stopReason === 'refusal') {
      finish(ctx, 'refusal');
      return;
    }
    if (reply.stopReason === 'max_tokens') {
      finish(ctx, 'max_tokens');
      return;
    }

    const toolUses = reply.content.filter(isToolUse);
    if (toolUses.length === 0) {
      finish(ctx, 'done');
      return;
    }

    const results = new Map<string, ToolResultBlock>();
    const awaiting = new Set<string>();
    for (const use of toolUses) {
      const tool = findTool(use.name);
      if (!tool) {
        results.set(
          use.id,
          toResultBlock(use.id, fail('invalid_input', `There is no tool called ${use.name}.`)),
        );
        continue;
      }
      if (tool.requiresConfirmationFor(use.input)) {
        awaiting.add(use.id);
        ctx.emit({
          type: 'confirm',
          toolUseId: use.id,
          name: use.name,
          input: use.input,
          reason: confirmationReason(use.name),
        });
        continue;
      }
      results.set(use.id, runTool(ctx, use.id, tool, use.input));
    }

    if (awaiting.size > 0) {
      session.pending = { toolUses, results, awaiting };
      finish(ctx, 'awaiting_confirmation');
      return;
    }
    session.messages.push({ role: 'user', content: resultsInOrder(toolUses, results) });
  }
  finish(ctx, 'turn_limit');
}

function runTool(ctx: RunContext, toolUseId: string, tool: RegisteredTool, input: unknown): ToolResultBlock {
  const result = tool.execute(ctx.toolContext, input);
  ctx.emit({ type: 'tool', name: tool.name, input, ok: result.ok, summary: summarise(result) });
  if (result.ok && result.data.cart !== undefined) {
    ctx.emit({ type: 'cart', cart: result.data.cart });
  }
  return toResultBlock(toolUseId, result);
}

function toResultBlock(toolUseId: string, result: ToolResult): ToolResultBlock {
  return {
    type: 'tool_result',
    tool_use_id: toolUseId,
    is_error: !result.ok,
    content: JSON.stringify(result),
  };
}

// The results must go back in the order the model asked for them, in one user message.
function resultsInOrder(
  toolUses: readonly ToolUseBlock[],
  results: ReadonlyMap<string, ToolResultBlock>,
): ToolResultBlock[] {
  return toolUses.flatMap((use) => {
    const result = results.get(use.id);
    return result ? [result] : [];
  });
}

function summarise(result: ToolResult): string {
  if (!result.ok) return result.error.message;
  if (result.data.total !== undefined) return `${result.data.shown} of ${result.data.total} matches`;
  if (result.data.cart !== undefined) return 'cart updated';
  return 'done';
}

function confirmationReason(name: string): string {
  return name === 'clear_cart'
    ? 'This empties the whole cart.'
    : 'This removes several products from the cart.';
}

function recordUsage(ctx: RunContext, inputTokens: number, outputTokens: number): void {
  const cost = ctx.deps.provider.estimateCostUsd(inputTokens, outputTokens);
  ctx.usage.inputTokens += inputTokens;
  ctx.usage.outputTokens += outputTokens;
  ctx.usage.costUsd += cost;
  ctx.deps.spend.record(cost);
}

function finish(ctx: RunContext, reason: StopReason): void {
  ctx.deps.logger.info(
    {
      cartId: ctx.session.cartId,
      reason,
      inputTokens: ctx.usage.inputTokens,
      outputTokens: ctx.usage.outputTokens,
    },
    'assistant turn finished',
  );
  ctx.emit({ type: 'usage', ...ctx.usage });
  ctx.emit({ type: 'stop', reason });
}

function isToolUse(block: ContentBlock): block is ToolUseBlock {
  return block.type === 'tool_use';
}

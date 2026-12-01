import type Anthropic from '@anthropic-ai/sdk';

// Both providers speak the Messages API shape, so the agent loop does not care which one answers.
export type Message = Anthropic.MessageParam;
export type ContentBlock = Anthropic.ContentBlock;
export type ToolUseBlock = Anthropic.ToolUseBlock;
export type ToolResultBlock = Anthropic.ToolResultBlockParam;
export type ToolSpec = Anthropic.Tool;

export interface ModelRequest {
  readonly system: string;
  readonly messages: readonly Message[];
  readonly tools: readonly ToolSpec[];
  readonly signal: AbortSignal;
  readonly onText: (delta: string) => void;
}

export interface ModelTurn {
  readonly content: readonly ContentBlock[];
  readonly stopReason: Anthropic.Message['stop_reason'];
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface ModelProvider {
  readonly name: 'claude' | 'offline';
  turn(request: ModelRequest): Promise<ModelTurn>;
  estimateCostUsd(inputTokens: number, outputTokens: number): number;
}

export type StopReason =
  'done' | 'awaiting_confirmation' | 'turn_limit' | 'refusal' | 'max_tokens' | 'spend_cap';

export type AssistantEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool'; name: string; input: unknown; ok: boolean; summary: string }
  | { type: 'confirm'; toolUseId: string; name: string; input: unknown; reason: string }
  | { type: 'cart'; cart: unknown }
  | { type: 'usage'; inputTokens: number; outputTokens: number; costUsd: number }
  | { type: 'stop'; reason: StopReason }
  | { type: 'error'; code: string; message: string };

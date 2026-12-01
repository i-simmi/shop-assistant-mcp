// Dollars per million tokens, from the published Claude API prices. Change them here only.
export const PRICES_PER_MILLION_TOKENS = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20 },
} as const;

export type PricedModel = keyof typeof PRICES_PER_MILLION_TOKENS;

export function costUsd(model: PricedModel, inputTokens: number, outputTokens: number): number {
  const price = PRICES_PER_MILLION_TOKENS[model];
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

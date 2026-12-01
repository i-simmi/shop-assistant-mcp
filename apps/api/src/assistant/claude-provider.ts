import Anthropic from '@anthropic-ai/sdk';
import { costUsd, type PricedModel } from '../pricing';
import type { ModelProvider } from './types';

export class ModelUnavailableError extends Error {}

export function createClaudeProvider(options: {
  apiKey: string;
  model: PricedModel;
  timeoutMs: number;
}): ModelProvider {
  const client = new Anthropic({ apiKey: options.apiKey, timeout: options.timeoutMs, maxRetries: 2 });

  return {
    name: 'claude',
    estimateCostUsd: (inputTokens, outputTokens) => costUsd(options.model, inputTokens, outputTokens),

    async turn({ system, messages, tools, signal, onText }) {
      try {
        // Streaming keeps the connection busy while the model writes, so a slow reply does not
        // look like a dead connection to the browser.
        const stream = client.messages.stream(
          { model: options.model, max_tokens: 1024, system, messages: [...messages], tools: [...tools] },
          { signal },
        );
        stream.on('text', onText);
        const message = await stream.finalMessage();
        return {
          content: message.content,
          stopReason: message.stop_reason,
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
        };
      } catch (error) {
        if (error instanceof Anthropic.APIError) {
          throw new ModelUnavailableError(`The model service failed (status ${error.status ?? 'unknown'}).`, {
            cause: error,
          });
        }
        throw error;
      }
    },
  };
}

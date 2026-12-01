// Every call is checked against the schema before the handler runs, so a handler never sees
// input it was not written for. Invalid input never needs confirmation, because it will not run.
import type { Store } from '@shop/store';
import type { z } from 'zod';
import { fail, type ToolResult } from './result';

export interface ToolContext {
  readonly store: Store;
  readonly cartId: string;
}

export interface ToolDefinition<Schema extends z.ZodObject> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Schema;
  // A function lets a tool ask only for risky inputs, such as removing several items at once.
  readonly requiresConfirmation: boolean | ((input: z.output<Schema>) => boolean);
  readonly run: (context: ToolContext, input: z.output<Schema>) => ToolResult;
}

export interface RegisteredTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodObject;
  // True when some input of this tool can need confirmation, so a client can offer a confirm argument.
  readonly canRequireConfirmation: boolean;
  requiresConfirmationFor(rawInput: unknown): boolean;
  execute(context: ToolContext, rawInput: unknown): ToolResult;
}

export function defineTool<Schema extends z.ZodObject>(definition: ToolDefinition<Schema>): RegisteredTool {
  return {
    name: definition.name,
    description: definition.description,
    inputSchema: definition.inputSchema,
    canRequireConfirmation:
      definition.requiresConfirmation === true || typeof definition.requiresConfirmation === 'function',
    requiresConfirmationFor(rawInput) {
      const parsed = definition.inputSchema.safeParse(rawInput);
      if (!parsed.success) return false;
      const flag = definition.requiresConfirmation;
      return typeof flag === 'function' ? flag(parsed.data) : flag;
    },
    execute(context, rawInput) {
      const parsed = definition.inputSchema.safeParse(rawInput);
      if (!parsed.success) {
        const problems = parsed.error.issues
          .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
          .join('; ');
        return fail('invalid_input', `Invalid input for ${definition.name}. ${problems}.`);
      }
      return definition.run(context, parsed.data);
    },
  };
}

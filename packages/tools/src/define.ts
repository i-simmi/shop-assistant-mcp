/**
 * Defines a tool once. The definition holds the name, the description a model reads, the
 * Zod schema for its input, whether it needs the shopper's confirmation, and the handler.
 * defineTool wraps the handler so that every call is validated against the schema first;
 * no caller can run a handler with input that did not pass.
 */
import type { Store } from '@shop/store';
import type { z } from 'zod';
import { fail, type ToolResult } from './result';

/** What a handler is given besides its input: the store, and the cart the call is about. */
export interface ToolContext {
  readonly store: Store;
  readonly cartId: string;
}

/** The parts a tool author writes. */
export interface ToolDefinition<Schema extends z.ZodObject> {
  readonly name: string;
  /** Written for a model: when to use the tool, what it does, and what it returns. */
  readonly description: string;
  readonly inputSchema: Schema;
  /**
   * True when the call must be confirmed by the shopper before it runs. A function
   * decides from the input, for example "only when removing more than one item".
   */
  readonly requiresConfirmation: boolean | ((input: z.output<Schema>) => boolean);
  /** Does the work. Called only with input that passed the schema. */
  readonly run: (context: ToolContext, input: z.output<Schema>) => ToolResult;
}

/** A tool as the rest of the system sees it: the same shape for every tool, with the input still unchecked. */
export interface RegisteredTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodObject;
  /** Checks the input and reports whether this call needs confirmation. Invalid input needs none, because it will not run. */
  requiresConfirmationFor(rawInput: unknown): boolean;
  /** Checks the input, then runs the handler. Invalid input returns an invalid_input failure. */
  execute(context: ToolContext, rawInput: unknown): ToolResult;
}

/** Turns a tool definition into a registered tool with validation built in. */
export function defineTool<Schema extends z.ZodObject>(definition: ToolDefinition<Schema>): RegisteredTool {
  return {
    name: definition.name,
    description: definition.description,
    inputSchema: definition.inputSchema,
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

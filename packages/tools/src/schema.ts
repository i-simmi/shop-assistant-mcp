/**
 * Turns a tool's Zod input schema into the JSON Schema a model or an MCP client receives.
 *
 * Strict tool use needs `additionalProperties: false` on every object, which Zod sets.
 * Numeric bounds such as "1 to 20" are removed from the model-facing copy because strict
 * mode accepts a subset of JSON Schema; Zod still enforces them when the call runs, and
 * the description tells the model the range.
 */
import { z } from 'zod';
import type { RegisteredTool } from './define';

/** A JSON Schema object as plain data. */
export type JsonSchemaObject = Record<string, unknown>;

/** Keywords that are removed from the model-facing copy (Zod still checks them at run time). */
const NUMERIC_KEYWORDS = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf'];

/** Recursively removes the `$schema` marker and numeric bounds from a JSON Schema tree. */
function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (typeof node !== 'object' || node === null) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema' || NUMERIC_KEYWORDS.includes(key)) continue;
    out[key] = strip(value);
  }
  return out;
}

/** The JSON Schema for a tool's input, ready to send to a model or an MCP client. */
export function toJsonSchema(tool: RegisteredTool): JsonSchemaObject {
  const schema = z.toJSONSchema(tool.inputSchema) as JsonSchemaObject;
  return strip(schema) as JsonSchemaObject;
}

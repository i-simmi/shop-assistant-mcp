import { z } from 'zod';
import type { RegisteredTool } from './define';

export type JsonSchemaObject = Record<string, unknown>;

// Strict tool use rejects some JSON Schema keywords (the API names maxItems), so bounds are left out of the copy
// the model sees. Zod still enforces them, and the tool descriptions state the ranges.
const BOUND_KEYWORDS = [
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
  'minLength',
  'maxLength',
];

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (typeof node !== 'object' || node === null) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema' || BOUND_KEYWORDS.includes(key)) continue;
    out[key] = strip(value);
  }
  return out;
}

export function toJsonSchema(tool: RegisteredTool): JsonSchemaObject {
  return strip(z.toJSONSchema(tool.inputSchema)) as JsonSchemaObject;
}

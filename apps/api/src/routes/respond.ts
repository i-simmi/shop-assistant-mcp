import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { statusForToolError } from '../errors';
import type { ToolResult } from '@shop/tools';

// Turns a tool result into the HTTP response every REST route shares.
export function respondWithTool(c: Context, result: ToolResult, successStatus: ContentfulStatusCode = 200) {
  if (result.ok) {
    return c.json(result.data, successStatus);
  }
  return c.json(
    { error: { code: result.error.code, message: result.error.message } },
    statusForToolError(result.error.code),
  );
}

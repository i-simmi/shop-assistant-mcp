import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ToolErrorCode } from '@shop/tools';

// A failure the client should see, with a stable code. Anything else becomes a 500 with no detail.
export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const TOOL_ERROR_STATUS: Record<ToolErrorCode, ContentfulStatusCode> = {
  invalid_input: 400,
  invalid_range: 400,
  unknown_product: 404,
  not_in_cart: 404,
  cart_rule: 409,
};

export function statusForToolError(code: ToolErrorCode): ContentfulStatusCode {
  return TOOL_ERROR_STATUS[code];
}

// A tool reports a business problem as a failure with a code and a sentence a model can act on.
// It does not throw; the assistant passes the failure back to the model with is_error set.

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface ToolSuccess {
  readonly ok: true;
  readonly data: { readonly [key: string]: JsonValue };
}

export type ToolErrorCode =
  'invalid_input' | 'unknown_product' | 'not_in_cart' | 'cart_rule' | 'invalid_range';

export interface ToolFailure {
  readonly ok: false;
  readonly error: { readonly code: ToolErrorCode; readonly message: string };
}

export type ToolResult = ToolSuccess | ToolFailure;

export function succeed(data: ToolSuccess['data']): ToolSuccess {
  return { ok: true, data };
}

export function fail(code: ToolErrorCode, message: string): ToolFailure {
  return { ok: false, error: { code, message } };
}

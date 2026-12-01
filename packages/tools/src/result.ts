/**
 * The result every tool returns. A tool never throws for a business problem (an unknown
 * product, not enough stock): it returns a failure with a code and a sentence a model
 * or a person can act on. The assistant sends a failure back to the model with
 * is_error set, so the model can explain it or try something else.
 */

/** A JSON value, the only kind of data a tool result may hold. */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** A tool that worked: its data, which is safe to show to a model or to a person. */
export interface ToolSuccess {
  readonly ok: true;
  readonly data: { readonly [key: string]: JsonValue };
}

/** Why a tool did not work. The code is stable; the message is written for a reader. */
export type ToolErrorCode =
  | 'invalid_input'
  | 'unknown_product'
  | 'not_in_cart'
  | 'cart_rule'
  | 'invalid_range';

/** A tool that did not work. */
export interface ToolFailure {
  readonly ok: false;
  readonly error: { readonly code: ToolErrorCode; readonly message: string };
}

/** The outcome of one tool call. */
export type ToolResult = ToolSuccess | ToolFailure;

/** Builds a successful result. */
export function succeed(data: ToolSuccess['data']): ToolSuccess {
  return { ok: true, data };
}

/** Builds a failed result. */
export function fail(code: ToolErrorCode, message: string): ToolFailure {
  return { ok: false, error: { code, message } };
}

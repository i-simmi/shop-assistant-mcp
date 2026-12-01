/** Public entry point for the tool registry: the tools, how to define and run them, and their schemas. */
export { defineTool, type RegisteredTool, type ToolContext, type ToolDefinition } from './define';
export { fail, succeed, type JsonValue, type ToolErrorCode, type ToolFailure, type ToolResult, type ToolSuccess } from './result';
export { toJsonSchema, type JsonSchemaObject } from './schema';
export { findTool, TOOLS } from './registry';
export { presentCart } from './tools/cart-tools';
export { presentProduct } from './tools/catalogue-tools';

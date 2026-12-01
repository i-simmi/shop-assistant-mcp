/**
 * The one tool registry. The REST API's assistant, the MCP server and any future client
 * read their tools from this list, so a tool is defined once and reaches every caller.
 */
import type { RegisteredTool } from './define';
import { addToCartTool, clearCartTool, getCartTool, removeFromCartTool, setQuantityTool } from './tools/cart-tools';
import { getProductTool, searchProductsTool } from './tools/catalogue-tools';

/** Every tool the store offers, in the order they are listed to a model or a client. */
export const TOOLS: readonly RegisteredTool[] = [
  searchProductsTool,
  getProductTool,
  getCartTool,
  addToCartTool,
  setQuantityTool,
  removeFromCartTool,
  clearCartTool,
];

/** Looks a tool up by name. Returns undefined for a name the registry does not have. */
export function findTool(name: string): RegisteredTool | undefined {
  return TOOLS.find((tool) => tool.name === name);
}

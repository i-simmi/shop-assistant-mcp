import type { RegisteredTool } from './define';
import {
  addToCartTool,
  clearCartTool,
  getCartTool,
  removeFromCartTool,
  setQuantityTool,
} from './tools/cart-tools';
import { getProductTool, searchProductsTool } from './tools/catalogue-tools';

export const TOOLS: readonly RegisteredTool[] = [
  searchProductsTool,
  getProductTool,
  getCartTool,
  addToCartTool,
  setQuantityTool,
  removeFromCartTool,
  clearCartTool,
];

export function findTool(name: string): RegisteredTool | undefined {
  return TOOLS.find((tool) => tool.name === name);
}

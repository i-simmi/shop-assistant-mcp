import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Store } from '@shop/store';
import { presentProduct, TOOLS, type RegisteredTool, type ToolResult } from '@shop/tools';
import { z } from 'zod';

// Each tool gets the same name, description and input schema the assistant gets from the registry.
// The only addition is a confirm flag on tools that can ask for confirmation: an MCP client has
// no confirmation step of its own, so a destructive call is refused until it is repeated with confirm.
export function createShopServer(store: Store, cartId: string): McpServer {
  const server = new McpServer({ name: 'shop-assistant', version: '0.1.0' });

  for (const tool of TOOLS) {
    registerTool(server, tool, store, cartId);
  }

  server.registerResource(
    'catalogue',
    'shop://catalogue',
    {
      title: 'Product catalogue',
      description: 'Every product on sale, with price, stock, tags and description.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(store.catalogue.list().map(presentProduct)),
        },
      ],
    }),
  );

  return server;
}

function registerTool(server: McpServer, tool: RegisteredTool, store: Store, cartId: string): void {
  const shape = tool.canRequireConfirmation
    ? { ...tool.inputSchema.shape, confirm: z.boolean().optional() }
    : tool.inputSchema.shape;

  server.registerTool(
    tool.name,
    { description: tool.description, inputSchema: shape },
    (args: Record<string, unknown>) => {
      const { confirm, ...input } = args;
      if (tool.requiresConfirmationFor(input) && confirm !== true) {
        return textResult(
          `This action needs the shopper's confirmation before it runs. Call ${tool.name} again with confirm set to true once they agree.`,
          false,
        );
      }
      return toCallResult(tool.execute({ store, cartId }, input));
    },
  );
}

function toCallResult(result: ToolResult) {
  if (result.ok) {
    return textResult(JSON.stringify(result.data), false);
  }
  return textResult(`${result.error.code}: ${result.error.message}`, true);
}

function textResult(text: string, isError: boolean) {
  return { content: [{ type: 'text' as const, text }], isError };
}

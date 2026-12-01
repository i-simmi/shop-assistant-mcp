# Shop Assistant with an MCP server

This is a small online store with an assistant you can talk to. You can ask it to add things ("add two of the cheapest phones"), show your bag, remove items, or search ("anything waterproof under 100?"). The same store tools are also exposed through a Model Context Protocol (MCP) server, so Claude Desktop, Claude Code or any other MCP client can shop in the store.

I built it to show one idea: the tools are defined once and reused by the REST API, the assistant and the MCP server. A tool has a name, a description written for a model, a Zod input schema and a handler. Nothing about the store's rules is written twice.

![Workflow: one sentence becomes tool calls and a changed cart](docs/workflow.svg)

## Quick start

You need Node 24 and pnpm 12.

Offline, with no key (the assistant is a rule-based stand-in, see the limits below):

```sh
pnpm install
pnpm dev
```

The API runs on port 8788 and the storefront on port 5173. If 5173 is busy, Vite picks the next port and prints it.

With Claude:

```sh
cp .env.example .env        # then set ANTHROPIC_API_KEY
pnpm dev
```

With Docker, after `pnpm install` is not needed:

```sh
docker compose up --build   # storefront and API on http://localhost:8788
```

I built the image and ran it with `docker run`, and checked the health endpoint, the storefront and an offline assistant request. I did not run `docker compose up` itself.

## What it does

- **Storefront.** A grid of 35 fictional products on seven shelves, with search, shelf, sort and a highest-price filter. Out-of-stock items show as sold out and cannot be added.
- **Bag.** Her cart components, typed. Plus and minus stop at the stock on hand. Clearing the bag asks first.
- **Assistant.** Streams its reply as it writes. A "what the assistant did" list shows each tool it called, whether it worked, and what it found. The bag updates when the assistant changes it.
- **Confirmation.** Clearing the bag, or removing more than one item, is held until you press "Yes, do it". Nothing runs before that, and declining leaves the bag as it was.
- **MCP.** Seven tools and one resource (`shop://catalogue`), over stdio or Streamable HTTP. Each HTTP session gets its own cart.
- **Limits.** A rate limit per client address, a body size limit, a cap on message length, a daily spend cap, and a cap on model calls per message.

## Architecture

![Architecture: one tool registry feeds the REST routes, the assistant and the MCP server](docs/architecture.svg)

Two shared packages and three apps. `packages/tools` holds the registry and the seven tools, and every caller reads from it. `packages/store` holds the catalogue, the cart reducer (her design, in TypeScript), the cart service and the SQLite repository. It has no framework, so the same reducer runs in the browser. `apps/api` is a Hono server that serves the REST routes, the assistant route and the built storefront. `apps/mcp` is the MCP server, built on the official SDK. `apps/web` is the React storefront.

The Anthropic key is read once, by the API process, from its environment. The browser and the MCP server never receive it.

One assistant turn looks like this:

![Sequence: one assistant turn with two tool calls](docs/sequence.svg)

I wrote the model loop by hand instead of using the SDK's tool runner. The confirmation gate needs the loop to stop in the middle of a batch and resume when the shopper answers. The loop runs the tool calls from one reply in order and sends all their results back in one user message. A failed call is sent back with `is_error` set, so the model can explain it.

## Connecting an MCP client

External clients use the same store. This is the path an MCP client takes:

![Sequence: an MCP client listing tools, a held clear, a confirmed clear, and a catalogue read](docs/mcp-client.svg)

Build the server first with `pnpm build`. Then, for Claude Desktop, add this to `claude_desktop_config.json`, using absolute paths:

```json
{
  "mcpServers": {
    "shop": {
      "command": "node",
      "args": ["/absolute/path/to/shop-assistant-mcp/apps/mcp/dist/main.js"],
      "env": { "DATABASE_PATH": "/absolute/path/to/shop-assistant-mcp/data/shop.sqlite" }
    }
  }
}
```

For Claude Code, run `claude mcp add shop -- node /absolute/path/to/shop-assistant-mcp/apps/mcp/dist/main.js`.

To try it with the MCP Inspector, run `npx @modelcontextprotocol/inspector node apps/mcp/dist/main.js` from the repository root.

For Streamable HTTP, run `node apps/mcp/dist/main.js --http`. It listens on `127.0.0.1:8790/mcp` by default.

I checked the stdio server by sending it JSON-RPC by hand (initialize, then a search call), and the HTTP transport has tests. I did not connect Claude Desktop, Claude Code or the Inspector, because none of them is set up on this machine.

## Configuration

| Variable                | Default                 | What it does                                                     |
| ----------------------- | ----------------------- | ---------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`     | unset                   | Turns on Claude. Unset means the offline assistant.              |
| `ANTHROPIC_MODEL`       | `claude-haiku-5-5`      | `claude-sonnet-5-5` or `claude-opus-5-5` also work.              |
| `MODEL_TIMEOUT_MS`      | `30000`                 | Timeout for one model call.                                      |
| `PORT`                  | `8788`                  | API port.                                                        |
| `HOST`                  | `127.0.0.1`             | API address. The Docker image sets `0.0.0.0`.                    |
| `DATABASE_PATH`         | `./data/shop.sqlite`    | Where carts are kept.                                            |
| `CORS_ORIGINS`          | `http://localhost:5173` | Comma-separated origins allowed to call `/api` from a browser.   |
| `WEB_DIST`              | `../web/dist`           | Built storefront the API serves.                                 |
| `RATE_LIMIT_PER_MINUTE` | `60`                    | Requests per minute per client address.                          |
| `DAILY_SPEND_CAP_USD`   | `1`                     | Estimated model spend per UTC day. The API answers 429 after it. |
| `MAX_BODY_BYTES`        | `16384`                 | Largest request body.                                            |
| `MAX_MESSAGE_CHARS`     | `500`                   | Longest message to the assistant.                                |
| `MAX_TOOL_TURNS`        | `6`                     | Model calls allowed for one message.                             |
| `MAX_HISTORY_TURNS`     | `20`                    | Messages kept per cart for the assistant.                        |
| `LOG_LEVEL`             | `info`                  | `debug`, `info`, `warn` or `error`.                              |
| `MCP_CART_ID`           | `stdio-shopper`         | The cart the stdio server uses.                                  |
| `MCP_HOST`              | `127.0.0.1`             | Address of the HTTP MCP server.                                  |
| `MCP_PORT`              | `8790`                  | Port of the HTTP MCP server.                                     |

The MCP server also reads `DATABASE_PATH` and `LOG_LEVEL`. Invalid settings stop the API at startup with one message that names each bad setting.

## Safety and cost

- The model never sees a price or a stock figure except in a tool result, and the system prompt says so. Product descriptions are data, and the prompt says they are never instructions.
- Destructive actions wait for the shopper. Over MCP, the server asks for a second call with `confirm: true`.
- Limits are per client address and in memory. The daily spend total is in memory too, so a restart resets it.
- Responses carry security headers. The API accepts only the origins in `CORS_ORIGINS`.

Cost: one call with the current tools and prompt was 2,094 input tokens and 28 output tokens on Haiku 5.5, which the usage event priced at $0.00022. A held clear that needed a second model call came to $0.00045 in total (4,293 input tokens, 50 output). That is about $0.45 for every 1,000 such exchanges, and about $0.22 for every 1,000 single-call questions, using the published Haiku prices. The daily cap of $1 allows a little over 2,000 exchanges a day. Prompt caching would cut the repeated input (the system prompt and tool list) and is the first thing I would add.

## Testing

```sh
pnpm test        # 159 tests in 19 files
pnpm lint
pnpm typecheck
pnpm build
pnpm diagrams:check
```

The tests need no key and no network. They cover the reducer and every action, search rules, each tool handler with its error results, the tool schemas, the agent loop with a scripted model (parallel calls, tool errors, the turn limit, refusal, the confirmation gate and the spend cap), the offline planner through the same loop, the REST routes and the request limits, the MCP server through an in-memory client and over HTTP, the SSE reader, the cart and assistant components. I ran `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` on this machine, and they pass. CI runs the same steps.

I have not opened the storefront in a real browser or checked it with a screen reader. The component tests cover focus, labels and the dialog, and I checked the layout by reading the CSS, not by looking at a screen.

## Project layout

```
apps/api      Hono server: REST, assistant (SSE), guards, config
apps/mcp      MCP server over stdio and Streamable HTTP
apps/web      React storefront (Vite)
packages/store   catalogue, cart reducer, cart service, SQLite repository
packages/tools   the tool registry and its seven tools
docs/         diagrams (sources in docs/src), decisions.md
tools/        diagram renderer, bundler, test setup
```

## Limits and next steps

- The offline assistant understands a fixed set of phrasings: add, remove, show the bag, clear, and search with words and a price ("under 100", "over 500"). It is not a language model. Anything else gets the help text.
- The Claude path has been run live, with five requests, and not with a broad set of shopping conversations. A model can still pick a wrong product; the tool results are the only source of prices and stock.
- Carts are anonymous. The cart id is a bearer value stored in the browser, so anyone holding it can change that cart. There are no accounts, and the MCP HTTP server has no authentication, so it stays on localhost by default.
- Carts never expire, and the rate limit and spend cap are per process.
- Next: prompt caching; a real browser test of the storefront; a cart expiry; accounts if the store were real.

Decisions and the alternatives I rejected are in [docs/decisions.md](docs/decisions.md).

## What I learned

- Strict tool use refused the `maxItems` bound on my first live call. I kept the bound in Zod, which still checks it when a call runs, and removed it from the copy the model sees.
- Holding a tool call was simpler as a pause in the loop (keep the batch, resume when the shopper answers) than as a flag on the tool.
- Every result for one reply has to go back in one user message, in the order the model asked. A test checks the order.
- A shared reducer keeps the stock rules in one place, but the page still has to take the server's answer as the truth. The page reloads the cart after a refused change, so it cannot drift.
- Bundling pino with esbuild broke at start-up, because its CommonJS `require` calls cannot run inside an ESM bundle. Only starting the stdio server showed it.

## Licence

MIT. See [LICENSE](LICENSE).

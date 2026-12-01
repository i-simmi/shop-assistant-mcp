# Decisions

Short entries, newest last. Each one says what I chose, what I considered, and why.

## 2026-12-01: Write the tool loop by hand

Chose a loop I own: the model is called, each tool call runs in this process, and all results go back in one user message. The confirmation gate needs the loop to stop mid-batch, keep the batch, and resume when the shopper answers. The SDK tool runner runs calls to completion and has no pause point for that, so I would have been fighting it. The loop and its helpers take about 250 lines, and each stop reason is a visible branch.

## 2026-12-01: Money is integer cents everywhere

Prices enter as dollars only at the tool boundary, where a model is most likely to write "499.5". Everything inside the store is cents, so totals never pick up floating point error. The text form ("$19.99") is produced in one function.

## 2026-12-01: Keep the original reducer and join it to the server

The original cart reducer (its action types and its Map of lines) is the cart rule, in TypeScript, in the store package. The server and the browser both run it. I added stock checks and set-quantity to it, and fixed the totals bug where each line multiplied the running total. Alternative: a server-only cart with a separate browser copy. Rejected, because two copies of the stock rules drift apart.

## 2026-12-01: Strict tool schemas without bounds in the model copy

The first live call was refused: strict tool use rejects `maxItems`. The model copy of each schema drops numeric and length bounds, and Zod still enforces them when a call runs. Alternative: remove strict mode. Rejected, because strict mode is what keeps the argument shapes exact.

## 2026-12-01: Haiku 5.5 as the default model

The brief asks for a cheap public demo. The model is set by `ANTHROPIC_MODEL`, limited to the three priced models, and the prices are in one file. A live call at the default costs a fraction of a cent.

## 2026-12-01: An offline planner over the same loop, not a canned reply

The offline assistant is a rule-based planner that feeds the same loop and the same tools. A canned-reply mock would not exercise the registry, the confirmation gate or the result handling. Its phrasings are fixed and listed in its tests, and it says so in the README.

## 2026-12-01: Carts are keyed by a browser-made id

No accounts. The browser makes a random id and keeps it in local storage. Anyone holding the id can use that cart, so the id is treated as a bearer value and must be long. Alternative: sign-in. Rejected as out of scope for a demo, and stated as a limit.

## 2026-12-01: Server-sent events for the assistant, a second POST to confirm

The reply flows one way, so SSE is enough and needs no WebSocket server. A confirmation is a separate POST that streams the rest of the turn, which keeps each request simple.

## 2026-12-01: Bundle the workspace, not the npm packages

esbuild bundles `@shop/*` into the output and leaves npm packages to `node_modules`. Bundling pino broke its CommonJS requires inside an ESM bundle, and the failure only showed when the stdio server started.

## 2026-12-01: Confirmation for MCP clients is a second call with confirm set

An MCP client has no protocol step for "ask the user before this tool runs" that the server can rely on. The server refuses a clear or multi-item removal until the same call is repeated with `confirm: true`. Claude Desktop and Claude Code may ask the user first anyway; the server does not depend on it.

## 2026-12-01: One process serves the API and the built storefront

The Docker image has one port and one volume. The API serves `web/dist` and falls back to `index.html` for unknown paths. In development the Vite server proxies `/api` to the API.

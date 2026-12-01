"""Architecture: one tool registry feeds the REST routes, the assistant and the MCP server.

Cart changes all go through the cart service in packages/store, which keeps its rules and
writes to one SQLite file. The Anthropic key is read in one process only: the API.
"""
from scene import Scene

c = Scene("architecture", 1240, 640, "One tool registry, three ways in, one cart")

W, H = 245, 128
X = [20, 338, 656, 974]
TOP, MID, LOW = 80, 250, 420

c.node(X[0], TOP, W, H, "Storefront", ["React page in the browser", "Calls REST and the assistant"],
       "browser", "input")
c.node(X[1], TOP, W, H, "REST routes", ["/api/products, /api/cart", "Run the same tools"],
       "module", "action")
c.node(X[2], TOP, W, H, "Assistant", ["Tool loop on the Messages API", "At most six model calls"],
       "cloud", "action")
c.node(X[3], TOP, W, H, "MCP server", ["apps/mcp: stdio or HTTP", "Same tools, one cart per session"],
       "plug", "action")

c.node(X[1], MID, X[3] + W - X[1], 130, "One tool registry (packages/tools)", [
    "Seven tools: a name, a description written for a model, a Zod input schema and a handler",
    "Input is checked before any handler runs; failures come back as results, not exceptions",
    "clear_cart and multi-item removal are marked for confirmation",
], "module", "action")

c.node(X[1], LOW, X[2] + W - X[1], H, "Cart service (packages/store)", [
    "Stock, quantity and total rules; totals in whole cents",
    "The reducer is shared with the storefront",
], "process", "action")
c.store(X[3] + 40, LOW - 6, 190, 140, "SQLite file", ["one row per cart", "data/shop.sqlite"])

c.node(X[0], LOW, W, H, "Where the key lives", [
    "ANTHROPIC_API_KEY, API only",
    "Not sent to browser or MCP",
], "shield", "note")

for i in (1, 2, 3):
    c.link([(X[i] + W / 2, TOP + H), (X[i] + W / 2, MID)], "", None, None)
c.link([(X[0] + W, TOP + H / 2), (X[1], TOP + H / 2)], "REST", (X[0] + W + 40, TOP + H / 2 - 12), None)
c.link([(X[1] + 60, MID + 130), (X[1] + 60, LOW)], "", None, None)
c.link([(X[2] + W, LOW + H / 2), (X[3] + 40, LOW + H / 2)], "saves", (X[2] + W + 6, LOW + H / 2 - 12), None)

c.note(20, 560, 1200, 60, [
    "Routes call the tools directly; the assistant calls them after the model asks; the MCP server calls them when a client does.",
], role="note")

c.finish("Three ways in: the storefront calls the REST routes and the assistant route, and an MCP client calls the "
         "MCP server. All three call one tool registry. The registry calls the cart service in the store "
         "package, which saves to one SQLite file. Only the API process holds the Anthropic key.")

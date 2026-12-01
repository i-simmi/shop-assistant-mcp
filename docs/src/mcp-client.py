"""MCP client: an outside program uses the store through the MCP server, including a held action.

The client is Claude Desktop or Claude Code. Both call the same tools the assistant uses; the
server asks for a second call with confirm set to true before it empties a cart.
"""
from scene import Sequence

s = Sequence("mcp-client", 1240, 800, "An MCP client shopping in the store", [
    ("Claude Desktop", "or Claude Code", "input"),
    ("MCP server", "apps/mcp, stdio or HTTP", "action"),
    ("Tool registry", "the same seven tools", "action"),
    ("Store", "catalogue and carts", "data"),
], margin=40, head_w=220)

s.message(0, 1, 170, "initialize, then tools/list", 1, mono=True)
s.message(1, 0, 208, "seven tools and one resource", 2, reply=True)
s.message(0, 1, 252, "tools/call clear_cart", 3, mono=True)
s.self_call(1, 286, "clear_cart needs confirm: held", 4)
s.message(1, 0, 340, "result: ask the shopper, then retry", 5, reply=True)
s.message(0, 1, 384, "tools/call clear_cart, confirm: true", 6, mono=True)
s.message(1, 2, 428, "execute(clear_cart)", 7, mono=True)
s.message(2, 3, 466, "empty the cart", 8)
s.message(3, 2, 504, "cart is empty", 9, reply=True)
s.message(2, 1, 542, "linesRemoved, cart", 10, reply=True)
s.message(1, 0, 580, "result: the bag is now empty", 11, reply=True)
s.message(0, 1, 624, "resources/read shop://catalogue", 12, mono=True)
s.message(1, 0, 662, "35 products as JSON", 13, reply=True)

s.note(20, 700, 1200, 60, [
    "Errors such as an unknown product come back as results marked isError, not as protocol failures.",
])

s.finish("UML sequence for an external MCP client. The client starts a session and lists the tools. Asked to "
         "empty the cart, it first gets a held result; only when it repeats the call with confirm set to true does "
         "the server run the same clear_cart tool the assistant uses. Finally the client reads the catalogue "
         "resource.")

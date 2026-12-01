"""Sequence: one assistant turn in which the model asks for two tools, from the browser and back.

Follows apps/api/src/assistant/agent.ts: the model's reply holds two tool_use blocks, the server runs
them in order against the store, and both results go back to the model in one user message.
"""
from scene import Sequence

s = Sequence("sequence", 1240, 740, "One assistant turn with two tool calls", [
    ("Browser", "storefront page", "input"),
    ("API", "POST /api/assistant", "action"),
    ("Model", "Claude or offline planner", "action"),
    ("Store", "tools and cart service", "data"),
], margin=40, head_w=220)

s.message(0, 1, 170, "POST {cartId, message}", 1, mono=True)
s.message(1, 2, 214, "turn 1: messages and tool list", 2)
s.message(2, 1, 258, "reply: two tool calls", 3, reply=True)
s.self_call(1, 292, "run each call, in order", 4)
s.message(1, 3, 354, "search_products(query, sort)", 5, mono=True)
s.message(3, 1, 392, "products, with their stock", 6, reply=True)
s.message(1, 3, 430, "add_to_cart(productId, 2)", 7, mono=True)
s.message(3, 1, 468, "cart with the new line", 8, reply=True)
s.message(1, 0, 506, "SSE: tool, tool, cart events", 9)
s.message(1, 2, 544, "turn 2: both results, one message", 10)
s.message(2, 1, 582, "reply: a short sentence", 11, reply=True)
s.message(1, 0, 620, "SSE: text, usage, stop", 12)

s.note(20, 656, 1200, 60, [
    "Both results go back in one user message, so the model sees the pair together. A failed call would be marked is_error.",
])

s.finish("UML sequence for one assistant turn. The browser posts a message. The API asks the model, which replies "
         "with two tool calls. The API runs each call against the store, sends the tool and cart events to the "
         "browser, then returns both results to the model in one message. The model's final sentence streams to "
         "the browser, followed by the usage totals and a stop event.")

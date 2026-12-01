"""Workflow: one shopper sentence becomes tool calls and a changed cart, with the stops by design.

Order taken from apps/api: the assistant route takes the message, the agent loop asks the model,
the registry runs each tool call (the confirmation gate and the turn limit can stop it), the cart
service saves the change, the results go back to the model, and the reply streams to the page.
"""
from scene import Scene

c = Scene("workflow", 1240, 640, "From one sentence to a changed cart")

W, H = 245, 128
X = [20, 338, 656, 974]
TOP, LOW = 80, 290

c.node(X[0], TOP, W, H, "Shopper types", ["Types a sentence such as", "“add two cheapest phones”"], "person")
c.node(X[1], TOP, W, H, "Model picks tools", ["Claude or offline planner", "Picks tools from registry"],
       "cloud", "action")
c.node(X[2], TOP, W, H, "Server runs tools", ["search, then add_to_cart", "Stock and cart rules here"],
       "module", "action")
c.node(X[3], TOP, W, H, "Cart saved", ["Same cart service as REST", "Totals in whole cents"], "file", "data")

c.node(X[3], LOW, W, H, "Result goes back", ["One user message with", "every tool result"], "shield", "action")
c.node(X[2], LOW, W, H, "Model writes reply", ["Quotes only tool results", "Ends on a stop_reason"],
       "cloud", "action")
c.node(X[1], LOW, W, H, "Reply streams", ["Text streams as it arrives", "Trail lists each tool"],
       "browser", "action")
c.node(X[0], LOW, W, H, "Cart panel updates", ["cart event replaces lines", "Totals show the new cart"],
       "person", "data")

mid_top, mid_low = TOP + H / 2, LOW + H / 2
for i, label in enumerate(["message", "tools", "changes"]):
    c.link([(X[i] + W, mid_top), (X[i + 1], mid_top)], label, (X[i] + W + 36, mid_top - 12), None)
    c.step(X[i] + W + 36, mid_top + 24, i + 1)
c.link([(X[3] + W / 2, TOP + H), (X[3] + W / 2, LOW)], "results", (X[3] + W / 2 + 44, 252), None)
c.step(X[3] + W / 2 - 24, 248, 4)
for n, (i, label) in enumerate([(3, "reply"), (2, "text"), (1, "cart")], start=5):
    c.link([(X[i], mid_low), (X[i - 1] + W, mid_low)], label, (X[i] - 36, mid_low - 12), None)
    c.step(X[i] - 36, mid_low + 24, n)

c.note(20, 458, 1200, 150, [
    "Confirmation: clearing the cart and removing several items wait for the shopper. Nothing runs until they say yes.",
    "Out of stock: the tool returns a readable failure, the model explains it, and the cart does not change.",
    "Turn limit: after six model calls for one message the loop stops and says so.",
    "Spend cap: once today's estimated spend is reached, the model is not called and the API answers 429.",
], title="Four places the flow stops, by design")

c.finish("A shopper's sentence goes to the assistant route. The model picks tool calls, and the server runs "
         "each one against the same cart service the REST routes use. Calls that change the cart wait for "
         "confirmation when they are destructive. The results go back to the model in one message, the reply "
         "streams to the page, and a cart event updates the bag. The flow stops at a confirmation, a failed "
         "tool, the turn limit or the spend cap.")

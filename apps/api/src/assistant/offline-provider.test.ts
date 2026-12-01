import { describe, expect, it } from 'vitest';
import { eventsOfType, harness, stopReasons, type Harness } from './test-support';

/** Sends one shopper message through the offline provider and returns the text of the final reply. */
async function say(h: Harness, message: string): Promise<string> {
  h.events.length = 0;
  await h.assistant.sendMessage(h.session, message, h.emit, h.signal);
  return eventsOfType(h.events, 'text')
    .map((event) => event.delta)
    .join('');
}

describe('offline assistant, through the real tool loop', () => {
  it('adds the requested number of the cheapest product in a category', async () => {
    const h = harness();
    const reply = await say(h, 'add two of the cheapest phones');

    expect(reply).toBe('Added 2 × Zephyr A10. Your cart total is $258.00.');
    expect(h.store.cart.view('test-cart-1').items).toEqual([
      expect.objectContaining({ productId: 'zephyr-a10', quantity: 2 }),
    ]);
    expect(stopReasons(h.events)).toEqual(['done']);
  });

  it('lists the cart with its total', async () => {
    const h = harness();
    h.store.cart.add('test-cart-1', 'glide-mouse', 2);
    expect(await say(h, "what's in my cart?")).toBe('In your cart: 2 × Glide Mouse ($58.00). Total $58.00.');
  });

  it('says so when the cart is empty', async () => {
    expect(await say(harness(), 'show my cart')).toBe('Your cart is empty.');
  });

  it('searches by a word and a price ceiling', async () => {
    const reply = await say(harness(), 'do you have anything waterproof under 100?');
    expect(reply).toMatch(/^I found 3 matching product\(s\)/);
    expect(reply).toContain('Dry Pouch 10L ($15.00)');
  });

  it('asks for confirmation before removing several items at once', async () => {
    const h = harness();
    h.store.cart.add('test-cart-1', 'lumen-book-14', 1);
    h.store.cart.add('test-cart-1', 'nova-pulse-9', 1);
    h.store.cart.add('test-cart-1', 'glide-mouse', 1);

    await say(h, 'remove everything over 500 dollars');
    expect(stopReasons(h.events)).toEqual(['awaiting_confirmation']);
    expect(h.store.cart.view('test-cart-1').items).toHaveLength(3);

    const [confirm] = eventsOfType(h.events, 'confirm');
    expect(confirm).toBeDefined();
    h.events.length = 0;
    await h.assistant.resolveConfirmation(h.session, confirm?.toolUseId ?? '', true, h.emit, h.signal);

    expect(h.store.cart.view('test-cart-1').items.map((item) => item.productId)).toEqual(['glide-mouse']);
  });

  it('asks for confirmation before emptying the cart', async () => {
    const h = harness();
    h.store.cart.add('test-cart-1', 'glide-mouse', 1);
    await say(h, 'clear my cart');
    expect(eventsOfType(h.events, 'confirm')).toHaveLength(1);
    expect(h.store.cart.view('test-cart-1').items).toHaveLength(1);
  });

  it('reports a product it cannot find rather than inventing one', async () => {
    expect(await say(harness(), 'add a unicorn')).toBe('I could not find anything matching "unicorn".');
  });

  it('explains what it can do when it cannot match the words', async () => {
    expect(await say(harness(), 'tell me a joke')).toMatch(/^Nothing in the store matches that/);
  });

  it('gives the help text for a message with no shopping words at all', async () => {
    expect(await say(harness(), 'please')).toMatch(/^I can search the store/);
  });
});

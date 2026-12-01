import { describe, expect, it } from 'vitest';
import { HttpError } from '../errors';
import {
  eventsOfType,
  expectToolResult,
  harness,
  scriptedProvider,
  stopReasons,
  text,
  toolUse,
} from './test-support';

describe('agent loop with a scripted model', () => {
  it('runs a tool and answers with the final text, totalling usage across the loop', async () => {
    const h = harness({
      provider: scriptedProvider([
        { content: [toolUse('t1', 'search_products', { query: 'waterproof', maxPrice: 100 })] },
        { content: [text('Two options are in stock.')] },
      ]),
    });
    await h.assistant.sendMessage(h.session, 'waterproof under 100?', h.emit, h.signal);

    expect(eventsOfType(h.events, 'tool')).toEqual([
      expect.objectContaining({ name: 'search_products', ok: true, summary: '3 of 3 matches' }),
    ]);
    expect(eventsOfType(h.events, 'text').map((e) => e.delta)).toEqual(['Two options are in stock.']);
    expect(eventsOfType(h.events, 'usage')[0]).toMatchObject({ inputTokens: 200, outputTokens: 100 });
    expect(stopReasons(h.events)).toEqual(['done']);
  });

  it('answers every tool call from one reply in a single user message, in order', async () => {
    const provider = scriptedProvider([
      { content: [toolUse('t1', 'get_cart', {}), toolUse('t2', 'search_products', { query: 'phone' })] },
      { content: [text('Done.')] },
    ]);
    const h = harness({ provider });
    await h.assistant.sendMessage(h.session, 'show me things', h.emit, h.signal);

    const resultMessage = provider.requests[1]?.messages.at(-1);
    expect(resultMessage?.role).toBe('user');
    expect(Array.isArray(resultMessage?.content) && resultMessage.content.map((b) => b.type)).toEqual([
      'tool_result',
      'tool_result',
    ]);
    expect(
      Array.isArray(resultMessage?.content) &&
        resultMessage.content.flatMap((b) => (b.type === 'tool_result' ? [b.tool_use_id] : [])),
    ).toEqual(['t1', 't2']);
    expect(expectToolResult(provider.requests[1]?.messages ?? [], 't2').content).toContain('"total"');
  });

  it('returns a failed tool as an error result the model can read', async () => {
    const provider = scriptedProvider([
      { content: [toolUse('t1', 'get_product', { productId: 'ghost' })] },
      { content: [text('I could not find that product.')] },
    ]);
    const h = harness({ provider });
    await h.assistant.sendMessage(h.session, 'tell me about ghost', h.emit, h.signal);

    const result = expectToolResult(provider.requests[1]?.messages ?? [], 't1');
    expect(result.is_error).toBe(true);
    expect(result.content).toContain('unknown_product');
  });

  it('stops at the turn limit instead of looping', async () => {
    const endless = Array.from({ length: 5 }, (_, i) => ({ content: [toolUse(`t${i}`, 'get_cart', {})] }));
    const provider = scriptedProvider(endless);
    const h = harness({ provider, maxToolTurns: 2 });
    await h.assistant.sendMessage(h.session, 'loop', h.emit, h.signal);

    expect(provider.requests).toHaveLength(2);
    expect(stopReasons(h.events)).toEqual(['turn_limit']);
  });

  it('does not run the tools in a reply the model refused', async () => {
    const h = harness({
      provider: scriptedProvider([
        { content: [toolUse('t1', 'add_to_cart', { productId: 'glide-mouse' })], stopReason: 'refusal' },
      ]),
    });
    await h.assistant.sendMessage(h.session, 'add it', h.emit, h.signal);

    expect(h.store.cart.view('test-cart-1').items).toEqual([]);
    expect(stopReasons(h.events)).toEqual(['refusal']);
  });

  it('stops on max_tokens without running a cut-off tool call', async () => {
    const h = harness({
      provider: scriptedProvider([
        { content: [toolUse('t1', 'add_to_cart', { productId: 'glide-mouse' })], stopReason: 'max_tokens' },
      ]),
    });
    await h.assistant.sendMessage(h.session, 'add it', h.emit, h.signal);

    expect(h.store.cart.view('test-cart-1').items).toEqual([]);
    expect(stopReasons(h.events)).toEqual(['max_tokens']);
  });

  it('does not call the model when the daily spend cap is already reached', async () => {
    const provider = scriptedProvider([{ content: [text('never sent')] }]);
    const h = harness({ provider, capUsd: 0 });
    await h.assistant.sendMessage(h.session, 'hello', h.emit, h.signal);

    expect(provider.requests).toHaveLength(0);
    expect(stopReasons(h.events)).toEqual(['spend_cap']);
  });
});

describe('the confirmation gate', () => {
  it('holds a clear_cart until the shopper approves it', async () => {
    const h = harness({
      provider: scriptedProvider([
        { content: [toolUse('c1', 'clear_cart', {})] },
        { content: [text('The cart is empty.')] },
      ]),
    });
    h.store.cart.add('test-cart-1', 'glide-mouse', 1);

    await h.assistant.sendMessage(h.session, 'empty my cart', h.emit, h.signal);
    expect(eventsOfType(h.events, 'confirm')).toEqual([
      expect.objectContaining({ toolUseId: 'c1', name: 'clear_cart' }),
    ]);
    expect(h.store.cart.view('test-cart-1').items).toHaveLength(1);
    expect(stopReasons(h.events)).toEqual(['awaiting_confirmation']);
    expect(h.session.pending).not.toBeNull();

    await h.assistant.resolveConfirmation(h.session, 'c1', true, h.emit, h.signal);
    expect(h.store.cart.view('test-cart-1').items).toEqual([]);
    expect(h.session.pending).toBeNull();
    expect(stopReasons(h.events).at(-1)).toBe('done');
  });

  it('declines a held action and tells the model nothing changed', async () => {
    const provider = scriptedProvider([
      { content: [toolUse('c1', 'clear_cart', {})] },
      { content: [text('Okay, I left your cart alone.')] },
    ]);
    const h = harness({ provider });
    h.store.cart.add('test-cart-1', 'glide-mouse', 1);

    await h.assistant.sendMessage(h.session, 'empty my cart', h.emit, h.signal);
    await h.assistant.resolveConfirmation(h.session, 'c1', false, h.emit, h.signal);

    expect(h.store.cart.view('test-cart-1').items).toHaveLength(1);
    const result = expectToolResult(provider.requests[1]?.messages ?? [], 'c1');
    expect(result.is_error).toBe(true);
    expect(result.content).toContain('declined');
  });

  it('refuses to confirm an action that is not waiting', async () => {
    const h = harness({ provider: scriptedProvider([{ content: [text('hi')] }]) });
    await expect(
      h.assistant.resolveConfirmation(h.session, 'nope', true, h.emit, h.signal),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it('waits for every held action in a batch before resuming the model', async () => {
    const provider = scriptedProvider([
      {
        content: [
          toolUse('r1', 'remove_from_cart', { productIds: ['glide-mouse', 'pulse-watch'] }),
          toolUse('r2', 'remove_from_cart', { productIds: ['glide-mouse', 'lumen-book-14'] }),
        ],
      },
      { content: [text('Done.')] },
    ]);
    const h = harness({ provider });
    h.store.cart.add('test-cart-1', 'glide-mouse', 1);
    h.store.cart.add('test-cart-1', 'lumen-book-14', 1);

    await h.assistant.sendMessage(h.session, 'remove stuff', h.emit, h.signal);
    expect(eventsOfType(h.events, 'confirm').map((e) => e.toolUseId)).toEqual(['r1', 'r2']);

    await h.assistant.resolveConfirmation(h.session, 'r1', true, h.emit, h.signal);
    expect(provider.requests).toHaveLength(1);

    await h.assistant.resolveConfirmation(h.session, 'r2', false, h.emit, h.signal);
    expect(provider.requests).toHaveLength(2);
    expect(stopReasons(h.events).at(-1)).toBe('done');
  });
});

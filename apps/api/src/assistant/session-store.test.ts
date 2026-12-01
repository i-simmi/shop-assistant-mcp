import { describe, expect, it } from 'vitest';
import { createSessionStore } from './session-store';
import { text, toolUse } from './test-support';

describe('session store', () => {
  it('refuses a second turn while one is running for the same cart', () => {
    const sessions = createSessionStore({ maxTurns: 5 });
    const first = sessions.begin('cart-aaaaaaaa');
    expect(first).not.toBeNull();
    expect(sessions.begin('cart-aaaaaaaa')).toBeNull();
    if (first) sessions.end(first);
    expect(sessions.begin('cart-aaaaaaaa')).not.toBeNull();
  });

  it('keeps only the most recent turns and never splits a tool call from its result', () => {
    const sessions = createSessionStore({ maxTurns: 2 });
    const session = sessions.begin('cart-bbbbbbbb');
    if (!session) throw new Error('busy');
    session.messages.push(
      { role: 'user', content: 'first' },
      { role: 'assistant', content: [toolUse('a', 'get_cart', {})] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: '{}' }] },
      { role: 'assistant', content: [text('ok')] },
      { role: 'user', content: 'second' },
      { role: 'assistant', content: [text('fine')] },
      { role: 'user', content: 'third' },
    );

    sessions.trim(session);

    expect(session.messages.map((m) => m.content)).toEqual(['second', [text('fine')], 'third']);
  });
});

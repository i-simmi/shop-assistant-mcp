import { describe, expect, it } from 'vitest';
import { readEvents, takeEvents } from './sse';

describe('takeEvents', () => {
  it('returns complete events and keeps an unfinished one for the next chunk', () => {
    const first = takeEvents('event: text\ndata: {"a":1}\n\nevent: tool\ndata: {"b"');
    expect(first.events).toEqual(['{"a":1}']);
    expect(first.rest).toBe('event: tool\ndata: {"b"');

    const second = takeEvents(`${first.rest}:2}\n\n`);
    expect(second.events).toEqual(['{"b":2}']);
  });

  it('joins several data lines of one event with a newline', () => {
    expect(takeEvents('data: one\ndata: two\n\n').events).toEqual(['one\ntwo']);
  });
});

describe('readEvents', () => {
  it('reads events that arrive split across chunks, including multi-byte text', async () => {
    const encoder = new TextEncoder();
    const bytes = encoder.encode('data: {"delta":"café"}\n\ndata: {"delta":"ok"}\n\n');
    const split = 14;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, split));
        controller.enqueue(bytes.slice(split));
        controller.close();
      },
    });

    const received: string[] = [];
    await readEvents(body, (data) => received.push(data));
    expect(received).toEqual(['{"delta":"café"}', '{"delta":"ok"}']);
  });
});

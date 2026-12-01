// Reads a server-sent events body. An event ends with a blank line; only the data lines matter
// here, because the server puts the event type inside the JSON payload too.
export function takeEvents(buffer: string): { events: string[]; rest: string } {
  const blocks = buffer.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events = blocks.flatMap((block) => {
    const data = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).replace(/^ /, ''));
    return data.length > 0 ? [data.join('\n')] : [];
  });
  return { events, rest };
}

export async function readEvents(
  body: ReadableStream<Uint8Array>,
  onData: (data: string) => void,
): Promise<void> {
  const reader = body.getReader();
  // stream: true keeps a multi-byte character that is split across two chunks intact.
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const taken = takeEvents(buffer);
    buffer = taken.rest;
    taken.events.forEach(onData);
  }
  buffer += decoder.decode();
  takeEvents(`${buffer}\n\n`).events.forEach(onData);
}

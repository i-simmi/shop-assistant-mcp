import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { CartItem } from '@shop/store/cart';
import { assistantApi, type AssistantApi } from '../api/assistant';
import type { AssistantEvent } from '../api/schemas';
import { toCartItems } from '../cart/from-api';
import { ConfirmDialog } from './ConfirmDialog';

const MAX_MESSAGE_CHARS = 500;

const TOOL_LABELS: Record<string, string> = {
  search_products: 'Searched the catalogue',
  get_product: 'Looked up a product',
  get_cart: 'Read your bag',
  add_to_cart: 'Added to your bag',
  set_quantity: 'Changed a quantity',
  remove_from_cart: 'Removed from your bag',
  clear_cart: 'Emptied your bag',
};

interface Message {
  readonly id: number;
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

interface TrailStep {
  readonly id: number;
  readonly name: string;
  readonly ok: boolean;
  readonly summary: string;
}

interface PendingAction {
  readonly toolUseId: string;
  readonly reason: string;
}

interface AssistantPanelProps {
  readonly cartId: string;
  readonly onCartChange: (items: readonly CartItem[]) => void;
  readonly assistant?: AssistantApi;
}

export function AssistantPanel({ cartId, onCartChange, assistant = assistantApi }: AssistantPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [trail, setTrail] = useState<TrailStep[]>([]);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<{ tokens: number; costUsd: number } | null>(null);
  const [draft, setDraft] = useState('');
  const nextId = useRef(0);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);

  function newId(): number {
    nextId.current += 1;
    return nextId.current;
  }

  function handle(event: AssistantEvent): void {
    switch (event.type) {
      case 'text': {
        const id = newId();
        setMessages((previous) => {
          const last = previous.at(-1);
          if (last?.role === 'assistant') {
            return [...previous.slice(0, -1), { ...last, text: last.text + event.delta }];
          }
          return [...previous, { id, role: 'assistant', text: event.delta }];
        });
        return;
      }
      case 'tool': {
        const id = newId();
        setTrail((previous) => [...previous, { id, name: event.name, ok: event.ok, summary: event.summary }]);
        return;
      }
      case 'confirm':
        setPending({ toolUseId: event.toolUseId, reason: event.reason });
        return;
      case 'cart':
        onCartChange(toCartItems(event.cart));
        return;
      case 'usage':
        setUsage({ tokens: event.inputTokens + event.outputTokens, costUsd: event.costUsd });
        return;
      case 'stop':
        setBusy(false);
        return;
      case 'error': {
        const id = newId();
        setMessages((previous) => [...previous, { id, role: 'assistant', text: event.message }]);
        setBusy(false);
        return;
      }
    }
  }

  async function run(
    start: (onEvent: (event: AssistantEvent) => void, signal: AbortSignal) => Promise<void>,
  ) {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    try {
      await start(handle, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = error instanceof Error ? error.message : 'Something went wrong.';
      const id = newId();
      setMessages((previous) => [
        ...previous,
        { id, role: 'assistant', text: `Sorry, that did not work. ${reason}` },
      ]);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const text = draft.trim();
    if (text.length === 0 || busy || pending) return;
    const id = newId();
    setDraft('');
    setMessages((previous) => [...previous, { id, role: 'user', text }]);
    void run((onEvent, signal) => assistant.send(cartId, text, onEvent, signal));
  }

  function decide(approve: boolean): void {
    if (!pending) return;
    const { toolUseId } = pending;
    setPending(null);
    void run((onEvent, signal) => assistant.confirm(cartId, toolUseId, approve, onEvent, signal));
  }

  return (
    <section className="assistant" aria-labelledby="assistant-title">
      <h2 id="assistant-title">ask the assistant</h2>
      <p className="assistant-hint">
        Try “add two of the cheapest phones”, “what is in my bag?” or “anything waterproof under 100?”
      </p>

      <div className="assistant-log" role="log" aria-live="polite" aria-label="Conversation">
        {messages.map((message) => (
          <p key={message.id} className={`bubble bubble-${message.role}`}>
            {message.text}
          </p>
        ))}
        {busy && (
          <p role="status" className="assistant-status">
            The assistant is answering…
          </p>
        )}
      </div>

      {trail.length > 0 && (
        <div className="trail">
          <h3>what the assistant did</h3>
          <ol aria-label="Tool calls made by the assistant">
            {trail.map((step) => (
              <li key={step.id}>
                <span>{TOOL_LABELS[step.name] ?? step.name}</span>: {step.summary}{' '}
                <span className={step.ok ? 'trail-ok' : 'trail-failed'}>{step.ok ? '(ok)' : '(failed)'}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {usage && (
        <p className="usage">
          Last turn: {usage.tokens} tokens, about ${usage.costUsd.toFixed(4)}.
        </p>
      )}

      <form className="assistant-form" onSubmit={submit}>
        <label htmlFor="assistant-message">Message</label>
        <div className="assistant-input-row">
          <input
            id="assistant-message"
            type="text"
            autoComplete="off"
            maxLength={MAX_MESSAGE_CHARS}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={busy || pending !== null}
          />
          <button
            type="submit"
            className="btn"
            disabled={busy || pending !== null || draft.trim().length === 0}
          >
            send
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={pending !== null}
        title="Confirm this change?"
        message={pending?.reason ?? ''}
        confirmLabel="Yes, do it"
        cancelLabel="No, leave it"
        onConfirm={() => decide(true)}
        onCancel={() => decide(false)}
      />
    </section>
  );
}

import type { Message, ToolResultBlock, ToolUseBlock } from './types';

// A tool batch the shopper has not yet confirmed. The loop resumes once every call is answered.
export interface PendingBatch {
  readonly toolUses: readonly ToolUseBlock[];
  readonly results: Map<string, ToolResultBlock>;
  readonly awaiting: Set<string>;
}

export interface Session {
  readonly cartId: string;
  readonly messages: Message[];
  pending: PendingBatch | null;
  busy: boolean;
}

export interface SessionStore {
  // Returns null when a turn is already running for this cart, so two requests cannot interleave.
  begin(cartId: string): Session | null;
  end(session: Session): void;
  trim(session: Session): void;
}

const MAX_SESSIONS = 1_000;

export function createSessionStore(options: { maxTurns: number }): SessionStore {
  const sessions = new Map<string, Session>();

  function evictIdle(): void {
    if (sessions.size <= MAX_SESSIONS) return;
    for (const [cartId, session] of sessions) {
      if (!session.busy && session.pending === null) {
        sessions.delete(cartId);
        return;
      }
    }
  }

  return {
    begin(cartId) {
      let session = sessions.get(cartId);
      if (!session) {
        session = { cartId, messages: [], pending: null, busy: false };
        sessions.set(cartId, session);
        evictIdle();
      }
      if (session.busy) return null;
      session.busy = true;
      return session;
    },

    end(session) {
      session.busy = false;
    },

    // A turn starts with a plain-text user message. Dropping whole turns keeps tool calls and
    // their results paired, which the API requires.
    trim(session) {
      const starts = session.messages.flatMap((message, index) =>
        message.role === 'user' && typeof message.content === 'string' ? [index] : [],
      );
      const excess = starts.length - options.maxTurns;
      if (excess > 0 && starts[excess] !== undefined) {
        session.messages.splice(0, starts[excess]);
      }
    },
  };
}

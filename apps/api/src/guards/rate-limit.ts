// A fixed-window limiter per client address. It is in memory, so it resets on restart and
// counts per process: enough for one server, not for a fleet.
export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export interface RateLimiter {
  take(key: string): RateLimitDecision;
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const now = options.now ?? Date.now;
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    take(key) {
      const current = now();
      const window = windows.get(key);
      if (!window || window.resetAt <= current) {
        windows.set(key, { count: 1, resetAt: current + options.windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      if (window.count >= options.limit) {
        return { allowed: false, retryAfterSeconds: Math.ceil((window.resetAt - current) / 1000) };
      }
      window.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

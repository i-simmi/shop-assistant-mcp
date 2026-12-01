import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit';
import { createSpendCap } from './spend-cap';

describe('rate limiter', () => {
  it('refuses the request after the limit within one window, and says when to retry', () => {
    const now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now });
    expect(limiter.take('ip').allowed).toBe(true);
    expect(limiter.take('ip').allowed).toBe(true);
    expect(limiter.take('ip')).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it('allows again once the window has passed', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, now: () => now });
    limiter.take('ip');
    now = 1_000;
    expect(limiter.take('ip').allowed).toBe(true);
  });

  it('counts each address separately', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    limiter.take('a');
    expect(limiter.take('b').allowed).toBe(true);
  });
});

describe('spend cap', () => {
  it('is exhausted once the recorded spend reaches the cap', () => {
    const cap = createSpendCap({ capUsd: 0.01, now: () => new Date('2026-12-01T10:00:00Z') });
    cap.record(0.004);
    expect(cap.isExhausted()).toBe(false);
    cap.record(0.006);
    expect(cap.isExhausted()).toBe(true);
  });

  it('starts again on the next UTC day', () => {
    let day = new Date('2026-12-01T23:59:00Z');
    const cap = createSpendCap({ capUsd: 0.01, now: () => day });
    cap.record(0.02);
    expect(cap.isExhausted()).toBe(true);
    day = new Date('2026-12-02T00:01:00Z');
    expect(cap.isExhausted()).toBe(false);
    expect(cap.spentTodayUsd()).toBe(0);
  });
});

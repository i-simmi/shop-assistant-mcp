import { describe, expect, it } from 'vitest';
import { dollarsToCents, formatCents } from './money';

describe('formatCents', () => {
  it('formats whole dollars and cents with a thousands separator', () => {
    expect(formatCents(1999)).toBe('$19.99');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(123456)).toBe('$1,234.56');
  });

  it('refuses fractional cents instead of guessing', () => {
    expect(() => formatCents(10.5)).toThrow(RangeError);
  });
});

describe('dollarsToCents', () => {
  it('rounds to the nearest whole cent', () => {
    expect(dollarsToCents(19.99)).toBe(1999);
    expect(dollarsToCents(0.1 + 0.2)).toBe(30);
  });
});

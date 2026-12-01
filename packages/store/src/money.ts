// Amounts are integer cents everywhere; only the display layer turns them into a string.

export function formatCents(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new RangeError(`Money must be whole cents, got ${cents}`);
  }
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const dollars = Math.floor(absolute / 100);
  const remainder = String(absolute % 100).padStart(2, '0');
  return `${sign}$${dollars.toLocaleString('en-US')}.${remainder}`;
}

// Rounding, not truncation: 0.1 + 0.2 dollars is 30 cents, not 29.
export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

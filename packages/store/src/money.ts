/**
 * Money helpers. Every amount in the system is an integer number of cents, so
 * adding and multiplying never picks up floating point error. Only the display
 * layer turns cents into a string.
 */

/** Formats an integer amount of cents as a US dollar string, for example 1999 becomes "$19.99". */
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

/**
 * Converts a dollar amount typed by a person or a model (for example 499.5) into cents.
 * Rounds to the nearest cent so that 0.1 + 0.2 style inputs still give a whole number.
 */
export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

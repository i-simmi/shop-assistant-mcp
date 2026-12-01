import { describe, expect, it } from 'vitest';
import { createCatalogue } from './catalogue';
import { SEED_PRODUCTS } from './seed';
import { clampLimit, normaliseWord, searchProducts, tokenise, MAX_LIMIT, DEFAULT_LIMIT } from './search';

const seeded = createCatalogue();
const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

describe('word normalisation', () => {
  it('drops a plural s but keeps words that end in ss', () => {
    expect(normaliseWord('Phones')).toBe('phone');
    expect(normaliseWord('glass')).toBe('glass');
    expect(normaliseWord('bus')).toBe('bus');
  });

  it('splits on punctuation and hyphens', () => {
    expect(tokenise('Noise-cancelling, earbuds!')).toEqual(['noise', 'cancelling', 'earbud']);
  });
});

describe('searchProducts', () => {
  it('finds products by a word in the name, and by plural form', () => {
    const result = seeded.search({ text: 'phones' });
    expect(result.items.some((p) => p.category === 'phone')).toBe(true);
    expect(seeded.search({ category: 'phone' }).total).toBe(6);
  });

  it('requires every typed word to match (AND search), across name, tags and description', () => {
    const result = seeded.search({ text: 'waterproof phone' });
    // Both phones tagged waterproof match; the dry pouch matches "phones" in its description.
    expect(ids(result.items)).toEqual(expect.arrayContaining(['aurora-x2', 'aurora-mini', 'dry-pouch-10l']));
    expect(seeded.search({ text: 'waterproof submarine' }).total).toBe(0);
  });

  it('finds the waterproof items under 100 dollars that the assistant example asks about', () => {
    const result = seeded.search({ tag: 'waterproof', maxPriceCents: 10000, sort: 'price_asc' });
    // Equal prices fall back to name order, so Aqua comes before Wave.
    expect(ids(result.items)).toEqual(['dry-pouch-10l', 'aqua-swim-band', 'wave-splash-speaker']);
  });

  it('filters by category and by tag, exactly', () => {
    const audio = seeded.search({ category: 'audio' });
    expect(audio.items.every((p) => p.category === 'audio')).toBe(true);
    expect(audio.total).toBe(SEED_PRODUCTS.filter((p) => p.category === 'audio').length);
    // A tag match is on whole tags, so "water" does not match "waterproof".
    expect(seeded.search({ tag: 'water' }).total).toBe(0);
  });

  it('matches a tag written with a space for a hyphen', () => {
    expect(seeded.search({ tag: 'noise cancelling' }).items.map((p) => p.id)).toEqual(['sonic-buds-pro']);
  });

  it('applies an inclusive price range in cents', () => {
    const result = seeded.search({ minPriceCents: 5000, maxPriceCents: 10000, sort: 'price_asc' });
    expect(result.items.every((p) => p.priceCents >= 5000 && p.priceCents <= 10000)).toBe(true);
    expect(result.items.map((p) => p.priceCents)).toEqual(
      [...result.items.map((p) => p.priceCents)].sort((a, b) => a - b),
    );
  });

  it('sorts by price in both directions and by name', () => {
    const cheapFirst = seeded.search({ category: 'phone', sort: 'price_asc' }).items.map((p) => p.priceCents);
    const dearFirst = seeded.search({ category: 'phone', sort: 'price_desc' }).items.map((p) => p.priceCents);
    expect(cheapFirst[0]).toBe(12900);
    expect(dearFirst[0]).toBe(149900);
    const names = seeded.search({ category: 'phone', sort: 'name' }).items.map((p) => p.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it('ranks name matches above description matches by default', () => {
    const result = searchProducts(SEED_PRODUCTS, { text: 'watch' });
    expect(result.items[0]?.name).toBe('Pulse Watch');
  });

  it('limits the page but reports the full number of matches', () => {
    const result = seeded.search({ limit: 3 });
    expect(result.items).toHaveLength(3);
    expect(result.total).toBe(SEED_PRODUCTS.length);
  });

  it('returns nothing, not an error, when no product matches', () => {
    expect(seeded.search({ text: 'submarine' })).toEqual({ items: [], total: 0 });
  });
});

describe('clampLimit', () => {
  it('uses the default when no limit is given and caps very large limits', () => {
    expect(clampLimit(undefined)).toBe(DEFAULT_LIMIT);
    expect(clampLimit(10_000)).toBe(MAX_LIMIT);
    expect(clampLimit(0)).toBe(1);
  });
});

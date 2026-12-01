/**
 * Product search. Pure functions over a list of products, so the same rules serve
 * the REST API, the assistant and the MCP server, and are easy to test.
 *
 * Text search means: every word typed must appear somewhere in the product's name,
 * tags, category or description (an AND match). Words are compared in a simple
 * singular form, so "phones" finds "phone" and "headphones" finds "headphone".
 */
import { CATEGORIES, type Category, type Product } from './types';

/** How results are ordered. "relevance" puts name matches first, then the rest by name. */
export type SortOrder = 'relevance' | 'price_asc' | 'price_desc' | 'name';

/** The filters a caller can combine. Every field is optional. Prices are integer cents. */
export interface SearchCriteria {
  readonly text?: string;
  readonly category?: Category;
  readonly tag?: string;
  readonly minPriceCents?: number;
  readonly maxPriceCents?: number;
  readonly sort?: SortOrder;
  readonly limit?: number;
}

/** A page of results plus the number of matches before the limit, so callers can say "showing 5 of 12". */
export interface SearchResult {
  readonly items: readonly Product[];
  readonly total: number;
}

export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;

/** Lower-cases a word and drops a plural "s" from words longer than three letters ("phones" becomes "phone"). */
export function normaliseWord(word: string): string {
  const lower = word.toLowerCase();
  // "glass" and "class" keep their "ss"; only a true plural loses its final "s".
  return lower.length > 3 && lower.endsWith('s') && !lower.endsWith('ss') ? lower.slice(0, -1) : lower;
}

/** Splits text into normalised words, treating punctuation and hyphens as separators. */
export function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0)
    .map(normaliseWord);
}

/** The words a product can be found by, grouped by how strongly they should count. */
function fieldsOf(product: Product): { name: Set<string>; tags: Set<string>; rest: Set<string> } {
  return {
    name: new Set(tokenise(product.name)),
    tags: new Set(product.tags.flatMap((tag) => tokenise(tag))),
    rest: new Set([...tokenise(product.category), ...tokenise(product.description)]),
  };
}

/**
 * Scores a product against the words typed, or returns null when a word is missing.
 * A word found in the name counts most, then a tag, then the category or description.
 */
function scoreText(product: Product, words: readonly string[]): number | null {
  const fields = fieldsOf(product);
  let score = 0;
  for (const word of words) {
    if (fields.name.has(word)) score += 3;
    else if (fields.tags.has(word)) score += 2;
    else if (fields.rest.has(word)) score += 1;
    else return null;
  }
  return score;
}

/** True when the product carries the tag, comparing both sides in normalised form ("noise cancelling" matches "noise-cancelling"). */
function hasTag(product: Product, tag: string): boolean {
  const wanted = tokenise(tag).join(' ');
  return product.tags.some((own) => tokenise(own).join(' ') === wanted);
}

/** Clamps a requested limit to the allowed range, using the default when none is given. */
export function clampLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

/**
 * Runs a search over the products. Filters combine with AND. The result holds at most
 * `limit` products, and `total` counts every match before the limit is applied.
 */
export function searchProducts(products: readonly Product[], criteria: SearchCriteria = {}): SearchResult {
  const words = criteria.text ? tokenise(criteria.text) : [];
  const scored: Array<{ product: Product; score: number }> = [];

  for (const product of products) {
    if (criteria.category && product.category !== criteria.category) continue;
    if (criteria.tag && !hasTag(product, criteria.tag)) continue;
    if (criteria.minPriceCents !== undefined && product.priceCents < criteria.minPriceCents) continue;
    if (criteria.maxPriceCents !== undefined && product.priceCents > criteria.maxPriceCents) continue;
    const score = words.length === 0 ? 0 : scoreText(product, words);
    if (score === null) continue;
    scored.push({ product, score });
  }

  scored.sort((a, b) => compareProducts(a, b, criteria.sort ?? 'relevance'));
  return {
    items: scored.slice(0, clampLimit(criteria.limit)).map((entry) => entry.product),
    total: scored.length,
  };
}

/** Orders two scored products. Ties always fall back to name so results are stable. */
function compareProducts(
  a: { product: Product; score: number },
  b: { product: Product; score: number },
  sort: SortOrder,
): number {
  const byName = a.product.name.localeCompare(b.product.name);
  switch (sort) {
    case 'price_asc':
      return a.product.priceCents - b.product.priceCents || byName;
    case 'price_desc':
      return b.product.priceCents - a.product.priceCents || byName;
    case 'name':
      return byName;
    case 'relevance':
      return b.score - a.score || byName;
  }
}

/** Type guard used by the tools to accept only known shelves from untrusted input. */
export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

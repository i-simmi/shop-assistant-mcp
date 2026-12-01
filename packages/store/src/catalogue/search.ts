import type { Category, Product } from './types';

export const SORT_ORDERS = ['relevance', 'price_asc', 'price_desc', 'name'] as const;

export type SortOrder = (typeof SORT_ORDERS)[number];

export interface SearchCriteria {
  readonly text?: string;
  readonly category?: Category;
  readonly tag?: string;
  readonly minPriceCents?: number;
  readonly maxPriceCents?: number;
  readonly sort?: SortOrder;
  readonly limit?: number;
}

export interface SearchResult {
  readonly items: readonly Product[];
  readonly total: number;
}

export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;

// "phones" must find "phone". Only a plural s is dropped, so "glass" stays "glass".
export function normaliseWord(word: string): string {
  const lower = word.toLowerCase();
  return lower.length > 3 && lower.endsWith('s') && !lower.endsWith('ss') ? lower.slice(0, -1) : lower;
}

export function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0)
    .map(normaliseWord);
}

function fieldsOf(product: Product): { name: Set<string>; tags: Set<string>; rest: Set<string> } {
  return {
    name: new Set(tokenise(product.name)),
    tags: new Set(product.tags.flatMap((tag) => tokenise(tag))),
    rest: new Set([...tokenise(product.category), ...tokenise(product.description)]),
  };
}

// Every word must match somewhere. A name hit counts for more than a tag, and a tag for more than the description.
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

// Whole tags only, so tag "water" does not match "waterproof".
function hasTag(product: Product, tag: string): boolean {
  const wanted = tokenise(tag).join(' ');
  return product.tags.some((own) => tokenise(own).join(' ') === wanted);
}

export function clampLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

// total counts every match before the limit, so a caller can say "showing 5 of 12".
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

// Ties fall back to name so the order is stable between calls.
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

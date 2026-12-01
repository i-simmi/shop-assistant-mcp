import { describe, expect, it } from 'vitest';
import { createCatalogue } from './catalogue';
import { SEED_PRODUCTS } from './seed';
import type { Product } from './types';

describe('createCatalogue', () => {
  it('loads the seed catalogue with unique ids and sensible prices', () => {
    const catalogue = createCatalogue();
    expect(catalogue.size).toBe(SEED_PRODUCTS.length);
    expect(new Set(SEED_PRODUCTS.map((p) => p.id)).size).toBe(SEED_PRODUCTS.length);
    expect(SEED_PRODUCTS.every((p) => Number.isInteger(p.priceCents) && p.priceCents > 0)).toBe(true);
  });

  it('finds a product by id and returns undefined for an unknown id', () => {
    const catalogue = createCatalogue();
    expect(catalogue.get('nova-pulse-9')?.name).toBe('Nova Pulse 9');
    expect(catalogue.get('no-such-product')).toBeUndefined();
  });

  it('refuses two products with the same id', () => {
    const product: Product = {
      id: 'dup',
      name: 'Dup',
      category: 'home',
      priceCents: 100,
      stock: 1,
      tags: [],
      description: 'x',
    };
    expect(() => createCatalogue([product, product])).toThrow('Duplicate product id: dup');
  });
});

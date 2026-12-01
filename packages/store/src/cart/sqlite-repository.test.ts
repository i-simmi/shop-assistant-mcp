import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { createSqliteCartRepository } from './sqlite-repository';
import type { CartRepository } from './repository';
import type { CartItem } from './types';

const line: CartItem = {
  productId: 'glide-mouse',
  name: 'Glide Mouse',
  priceCents: 2900,
  stock: 50,
  quantity: 2,
};

const toCart = (...items: CartItem[]) => new Map(items.map((item) => [item.productId, item] as const));

const openRepos: CartRepository[] = [];
const tempDirs: string[] = [];

afterEach(() => {
  for (const repo of openRepos.splice(0)) repo.close();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function repoInMemory(): CartRepository {
  const repo = createSqliteCartRepository(':memory:');
  openRepos.push(repo);
  return repo;
}

describe('sqlite cart repository', () => {
  it('returns an empty cart for an id it has never seen', () => {
    expect(repoInMemory().load('nobody').size).toBe(0);
  });

  it('saves and loads a cart, keeping every field of each line', () => {
    const repo = repoInMemory();
    repo.save('c1', toCart(line));
    expect(repo.load('c1')).toEqual(toCart(line));
  });

  it('overwrites the stored cart on a second save', () => {
    const repo = repoInMemory();
    repo.save('c1', toCart(line));
    repo.save('c1', toCart({ ...line, quantity: 5 }));
    expect(repo.load('c1').get('glide-mouse')?.quantity).toBe(5);
  });

  it('removes the stored row when a cart is saved empty', () => {
    const repo = repoInMemory();
    repo.save('c1', toCart(line));
    repo.save('c1', new Map());
    expect(repo.load('c1').size).toBe(0);
  });

  it('keeps carts in a file across a restart', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shop-db-'));
    tempDirs.push(dir);
    const path = join(dir, 'nested', 'shop.sqlite');

    const first = createSqliteCartRepository(path);
    first.save('c1', toCart(line));
    first.close();

    const second = createSqliteCartRepository(path);
    openRepos.push(second);
    expect(second.load('c1')).toEqual(toCart(line));
  });

  it('refuses to show a stored row whose shape is wrong, rather than a wrong cart', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shop-db-'));
    tempDirs.push(dir);
    const path = join(dir, 'shop.sqlite');
    const repo = createSqliteCartRepository(path);
    openRepos.push(repo);

    const raw = new DatabaseSync(path);
    raw
      .prepare('INSERT INTO carts (cart_id, items, updated_at) VALUES (?, ?, ?)')
      .run('broken', '[{"productId":"x","quantity":"two"}]', new Date().toISOString());
    raw.close();

    expect(() => repo.load('broken')).toThrow('unexpected shape');
  });
});

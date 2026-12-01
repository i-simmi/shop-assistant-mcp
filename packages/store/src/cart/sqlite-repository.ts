// One row per cart, with its lines as JSON. Storing the whole cart in one value keeps each save
// a single write, so a crash cannot leave half a cart behind.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CartRepository } from './repository';
import type { CartItem } from './types';

export function createSqliteCartRepository(databasePath: string): CartRepository {
  if (databasePath !== ':memory:') {
    mkdirSync(dirname(databasePath), { recursive: true });
  }
  const db = new DatabaseSync(databasePath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS carts (
      cart_id    TEXT PRIMARY KEY,
      items      TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  const selectItems = db.prepare('SELECT items FROM carts WHERE cart_id = ?');
  const upsert = db.prepare(`
    INSERT INTO carts (cart_id, items, updated_at) VALUES (?, ?, ?)
    ON CONFLICT (cart_id) DO UPDATE SET items = excluded.items, updated_at = excluded.updated_at
  `);
  const remove = db.prepare('DELETE FROM carts WHERE cart_id = ?');

  return {
    load(cartId) {
      const row = selectItems.get(cartId) as { items: string } | undefined;
      return new Map(row ? parseItems(row.items) : []);
    },
    save(cartId, cart) {
      if (cart.size === 0) {
        remove.run(cartId);
        return;
      }
      upsert.run(cartId, JSON.stringify([...cart.values()]), new Date().toISOString());
    },
    close() {
      db.close();
    },
  };
}

// A row of the wrong shape is refused rather than shown: a silently wrong cart is worse than an error.
function parseItems(json: string): Array<[string, CartItem]> {
  const parsed: unknown = JSON.parse(json);
  if (!Array.isArray(parsed)) {
    throw new Error('Stored cart is not a list of lines');
  }
  return parsed.map((raw): [string, CartItem] => {
    if (!isCartItem(raw)) {
      throw new Error('Stored cart line has an unexpected shape');
    }
    return [raw.productId, raw];
  });
}

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.productId === 'string' &&
    typeof item.name === 'string' &&
    Number.isInteger(item.priceCents) &&
    Number.isInteger(item.stock) &&
    Number.isInteger(item.quantity)
  );
}

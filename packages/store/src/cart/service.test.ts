import { describe, expect, it } from 'vitest';
import { createCatalogue } from '../catalogue/catalogue';
import { createMemoryCartRepository } from './repository';
import { createCartService, type CartService } from './service';

/** A fresh service over the seed catalogue and an in-memory repository. */
function freshService(): CartService {
  return createCartService(createCatalogue(), createMemoryCartRepository());
}

describe('cart service', () => {
  it('adds a product and reports the new cart with totals in cents', () => {
    const cart = freshService();
    const result = cart.add('c1', 'nova-lite-3', 2);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.cart.items).toEqual([
      expect.objectContaining({ productId: 'nova-lite-3', quantity: 2, priceCents: 19900 }),
    ]);
    expect(result.cart.totalQuantity).toBe(2);
    expect(result.cart.totalCents).toBe(39800);
  });

  it('refuses an unknown product id with a message that says what to do', () => {
    const result = freshService().add('c1', 'made-up-id', 1);
    expect(result).toEqual({
      ok: false,
      failure: {
        code: 'unknown_product',
        message: 'No product has the id "made-up-id". Search the catalogue for the right id.',
      },
    });
  });

  it('refuses a sold-out product and leaves the cart unchanged', () => {
    const cart = freshService();
    const result = cart.add('c1', 'mug-warmer', 1);
    expect(result).toMatchObject({
      ok: false,
      failure: { code: 'cart_rule', message: 'Mug Warmer is sold out.' },
    });
    expect(cart.view('c1').items).toEqual([]);
  });

  it('refuses more than the stock and keeps what was already in the cart', () => {
    const cart = freshService();
    cart.add('c1', 'zephyr-fold', 1); // two in stock
    const result = cart.add('c1', 'zephyr-fold', 2);
    expect(result).toMatchObject({ ok: false, failure: { code: 'cart_rule' } });
    expect(cart.view('c1').items[0]?.quantity).toBe(1);
  });

  it('sets a quantity, and removes the line at zero', () => {
    const cart = freshService();
    cart.add('c1', 'glide-mouse', 1);
    expect(cart.setQuantity('c1', 'glide-mouse', 4)).toMatchObject({ ok: true, cart: { totalQuantity: 4 } });
    expect(cart.setQuantity('c1', 'glide-mouse', 0)).toMatchObject({ ok: true, cart: { items: [] } });
  });

  it('removes one product, and says so when it is not there', () => {
    const cart = freshService();
    cart.add('c1', 'glide-mouse', 1);
    expect(cart.remove('c1', 'glide-mouse')).toMatchObject({ ok: true, cart: { items: [] } });
    expect(cart.remove('c1', 'glide-mouse')).toEqual({
      ok: false,
      failure: {
        code: 'not_in_cart',
        message: '"glide-mouse" is not in the cart, so nothing was removed.',
      },
    });
  });

  it('clears the whole cart', () => {
    const cart = freshService();
    cart.add('c1', 'glide-mouse', 1);
    cart.add('c1', 'lumen-book-14', 1);
    expect(cart.clear('c1')).toMatchObject({ ok: true, cart: { items: [], totalCents: 0 } });
  });

  it('keeps every cart id separate', () => {
    const cart = freshService();
    cart.add('alice', 'glide-mouse', 1);
    expect(cart.view('bob').items).toEqual([]);
    expect(cart.view('alice').items).toHaveLength(1);
  });

  it('lists lines by name so the view is stable', () => {
    const cart = freshService();
    cart.add('c1', 'lumen-book-14', 1);
    cart.add('c1', 'glide-mouse', 1);
    expect(cart.view('c1').items.map((item) => item.name)).toEqual(['Glide Mouse', 'Lumen Book 14']);
  });
});

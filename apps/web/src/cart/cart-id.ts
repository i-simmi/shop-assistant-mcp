const STORAGE_KEY = 'shop.cartId';
const CART_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

// Storage can be blocked (private windows, strict privacy settings). Then the cart still works,
// but it lasts only as long as this page is open.
export function loadOrCreateCartId(): string {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && CART_ID_PATTERN.test(stored)) return stored;
    const created = crypto.randomUUID();
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

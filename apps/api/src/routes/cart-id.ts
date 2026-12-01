import { HttpError } from '../errors';

// A cart id is chosen by the browser and kept in local storage. It is a bearer value, not a
// login: anyone holding it can read and change that cart, so it must be long and random.
const CART_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function parseCartId(value: string | undefined): string {
  if (value === undefined || !CART_ID_PATTERN.test(value)) {
    throw new HttpError(
      400,
      'invalid_cart_id',
      'The cart id must be 8 to 64 letters, digits, hyphens or underscores.',
    );
  }
  return value;
}

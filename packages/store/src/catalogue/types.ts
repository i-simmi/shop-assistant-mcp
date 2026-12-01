/**
 * Product types shared by the store, the tools, the API and the storefront.
 * Products are plain data: nothing in them is executed, so a description is text
 * to be shown or searched, never an instruction.
 */

/** The shelves of the store. Kept as a closed list so searches can filter on them exactly. */
export const CATEGORIES = [
  'phone',
  'audio',
  'computer',
  'wearable',
  'home',
  'outdoor',
  'accessory',
] as const;

/** One of the shelves in {@link CATEGORIES}. */
export type Category = (typeof CATEGORIES)[number];

/** A product on sale. Prices are integer cents and stock is the number of units on the shelf. */
export interface Product {
  readonly id: string;
  readonly name: string;
  readonly category: Category;
  readonly priceCents: number;
  readonly stock: number;
  readonly tags: readonly string[];
  readonly description: string;
}

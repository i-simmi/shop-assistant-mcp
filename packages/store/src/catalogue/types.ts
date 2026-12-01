export const CATEGORIES = ['phone', 'audio', 'computer', 'wearable', 'home', 'outdoor', 'accessory'] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly category: Category;
  readonly priceCents: number;
  readonly stock: number;
  readonly tags: readonly string[];
  readonly description: string;
}

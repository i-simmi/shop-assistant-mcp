/**
 * The two tools that read the catalogue: search and single-product lookup.
 * Prices come out as text ("$19.99") for a model to quote, and as cents for code.
 */
import { CATEGORIES, dollarsToCents, formatCents, MAX_LIMIT, SORT_ORDERS, type Product } from '@shop/store';
import { z } from 'zod';
import { defineTool } from '../define';
import { fail, succeed, type JsonValue } from '../result';

/** The product fields a model or a shopper sees. The description is data, shown as text, never run. */
export function presentProduct(product: Product): { [key: string]: JsonValue } {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: formatCents(product.priceCents),
    priceCents: product.priceCents,
    stock: product.stock,
    inStock: product.stock > 0,
    tags: [...product.tags],
    description: product.description,
  };
}

const searchInput = z.object({
  query: z.string().min(1).max(200).optional().describe('Words that must all appear in the name, tags, category or description.'),
  category: z.enum(CATEGORIES).optional(),
  tag: z.string().min(1).max(60).optional().describe('An exact tag such as "waterproof" or "noise-cancelling".'),
  minPrice: z.number().min(0).optional().describe('Lowest price in dollars.'),
  maxPrice: z.number().min(0).optional().describe('Highest price in dollars.'),
  sort: z.enum(SORT_ORDERS).optional().describe('Default "relevance". Use "price_asc" for cheapest first.'),
  limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`How many products to return, 1 to ${MAX_LIMIT}. Default 10.`),
});

/** Searches the catalogue by words, shelf, tag and price. Returns the matches and the total count. */
export const searchProductsTool = defineTool({
  name: 'search_products',
  description: [
    'Search the store catalogue. Use it to find products by words, shelf (category), tag or price before adding anything.',
    'Words must all match. Prices are in dollars. Use sort "price_asc" to find the cheapest and "price_desc" for the most expensive.',
    'Returns the matching products with id, price, stock and tags, plus "total", the number of matches before the limit.',
    'An empty result is not an error: it means nothing matches.',
  ].join(' '),
  inputSchema: searchInput,
  requiresConfirmation: false,
  run({ store }, input) {
    if (input.minPrice !== undefined && input.maxPrice !== undefined && input.minPrice > input.maxPrice) {
      return fail('invalid_range', 'minPrice is higher than maxPrice, so nothing can match.');
    }
    const result = store.catalogue.search({
      text: input.query,
      category: input.category,
      tag: input.tag,
      minPriceCents: input.minPrice === undefined ? undefined : dollarsToCents(input.minPrice),
      maxPriceCents: input.maxPrice === undefined ? undefined : dollarsToCents(input.maxPrice),
      sort: input.sort,
      limit: input.limit,
    });
    return succeed({
      total: result.total,
      shown: result.items.length,
      products: result.items.map(presentProduct),
    });
  },
});

const getProductInput = z.object({
  productId: z.string().min(1).max(100).describe('The product id, for example "nova-pulse-9", as returned by search_products.'),
});

/** Looks one product up by its id. */
export const getProductTool = defineTool({
  name: 'get_product',
  description: [
    'Get the full details of one product by its id: price, stock, tags and description.',
    'Use it when you already have an id and need to check stock or price before quoting it.',
    'Returns unknown_product if no product has that id.',
  ].join(' '),
  inputSchema: getProductInput,
  requiresConfirmation: false,
  run({ store }, input) {
    const product = store.catalogue.get(input.productId);
    if (!product) {
      return fail('unknown_product', `No product has the id "${input.productId}". Search the catalogue for the right id.`);
    }
    return succeed({ product: presentProduct(product) });
  },
});

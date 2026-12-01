// Every response from the API is checked here before the app uses it.
import { z } from 'zod';

export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  price: z.string(),
  priceCents: z.number().int(),
  stock: z.number().int(),
  inStock: z.boolean(),
  tags: z.array(z.string()),
  description: z.string(),
});

export const productListSchema = z.object({
  total: z.number().int(),
  shown: z.number().int(),
  products: z.array(productSchema),
});

export const cartLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  quantity: z.number().int(),
  unitPrice: z.string(),
  unitPriceCents: z.number().int(),
  stock: z.number().int(),
  lineTotal: z.string(),
});

export const cartSchema = z.object({
  cartId: z.string(),
  items: z.array(cartLineSchema),
  totalQuantity: z.number().int(),
  total: z.string(),
  totalCents: z.number().int(),
});

export const cartEnvelopeSchema = z.object({ cart: cartSchema });

export const errorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export const assistantEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), delta: z.string() }),
  z.object({
    type: z.literal('tool'),
    name: z.string(),
    input: z.unknown(),
    ok: z.boolean(),
    summary: z.string(),
  }),
  z.object({
    type: z.literal('confirm'),
    toolUseId: z.string(),
    name: z.string(),
    input: z.unknown(),
    reason: z.string(),
  }),
  z.object({ type: z.literal('cart'), cart: cartSchema }),
  z.object({
    type: z.literal('usage'),
    inputTokens: z.number(),
    outputTokens: z.number(),
    costUsd: z.number(),
  }),
  z.object({ type: z.literal('stop'), reason: z.string() }),
  z.object({ type: z.literal('error'), code: z.string(), message: z.string() }),
]);

export type Product = z.infer<typeof productSchema>;
export type ApiCart = z.infer<typeof cartSchema>;
export type AssistantEvent = z.infer<typeof assistantEventSchema>;

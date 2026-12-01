// A rule-based stand-in for the model. It reads the shopper's last message, picks the tool
// calls the same way every time, and writes a reply from their results. It is not a language
// model: it understands a fixed set of phrasings, and anything else gets the help text.
import { tokenise, type Category } from '@shop/store';
import type { Message, ModelProvider, ModelTurn, ToolResultBlock, ToolUseBlock } from './types';

const CATEGORY_WORDS: Record<string, Category> = {
  phone: 'phone',
  phones: 'phone',
  smartphone: 'phone',
  smartphones: 'phone',
  laptop: 'computer',
  laptops: 'computer',
  computer: 'computer',
  computers: 'computer',
  tablet: 'computer',
  tablets: 'computer',
  headphone: 'audio',
  headphones: 'audio',
  earbud: 'audio',
  earbuds: 'audio',
  speaker: 'audio',
  speakers: 'audio',
  watch: 'wearable',
  watches: 'wearable',
  smartwatch: 'wearable',
  smartwatches: 'wearable',
};

const FILLER = new Set([
  'a',
  'an',
  'the',
  'of',
  'to',
  'me',
  'my',
  'i',
  'in',
  'is',
  'are',
  'any',
  'anything',
  'do',
  'you',
  'have',
  'got',
  'show',
  'find',
  'search',
  'for',
  'please',
  'want',
  'need',
  'some',
  'what',
  'whats',
  'there',
  'and',
  'with',
  'cheap',
  'cheapest',
  'lowest',
  'expensive',
  'priciest',
  'most',
  'highest',
  'items',
  'item',
  'stuff',
  'everything',
  'all',
  'add',
  'put',
  'buy',
  'get',
  'remove',
  'take',
  'out',
  'delete',
  'drop',
  'under',
  'below',
  'over',
  'above',
  'less',
  'than',
  'more',
  'cheaper',
  'up',
  'to',
  'at',
  'least',
  'most',
  'dollars',
  'bucks',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'couple',
  'empty',
  'clear',
  'cart',
  'bag',
  'basket',
]);

const COUNT_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  couple: 2,
};

const PRICE = '\\$?\\s*(\\d+(?:\\.\\d{1,2})?)';
const UNDER = new RegExp(`\\b(?:under|below|less than|cheaper than|up to|at most)\\s*${PRICE}`);
const OVER = new RegExp(`\\b(?:over|above|more than|at least)\\s*${PRICE}`);

type Intent =
  | { kind: 'help' }
  | { kind: 'show' }
  | { kind: 'clear' }
  | { kind: 'add'; count: number; words: string[]; order: Order; category?: Category }
  | { kind: 'remove'; words: string[]; minDollars?: number; maxDollars?: number }
  | {
      kind: 'search';
      words: string[];
      order: Order;
      category?: Category;
      minDollars?: number;
      maxDollars?: number;
    };

type Order = 'relevance' | 'price_asc' | 'price_desc';

interface Done {
  readonly name: string;
  readonly ok: boolean;
  readonly data: Record<string, unknown>;
  readonly message: string;
}

type Step = { kind: 'call'; name: string; input: Record<string, unknown> } | { kind: 'answer'; text: string };

function priceBounds(text: string): { minDollars?: number; maxDollars?: number } {
  const under = UNDER.exec(text);
  const over = OVER.exec(text);
  return {
    ...(under?.[1] ? { maxDollars: Number(under[1]) } : {}),
    ...(over?.[1] ? { minDollars: Number(over[1]) } : {}),
  };
}

function orderOf(text: string): Order {
  if (/\b(cheap|cheapest|lowest)\b/.test(text)) return 'price_asc';
  if (/\b(expensive|priciest|most expensive|highest)\b/.test(text)) return 'price_desc';
  return 'relevance';
}

function categoryAndWords(text: string): { category?: Category; words: string[] } {
  const tokens = tokenise(text).filter((token) => !/^\d+$/.test(token));
  const category = tokens.map((token) => CATEGORY_WORDS[token]).find((value) => value !== undefined);
  const words = tokens.filter((token) => !FILLER.has(token) && !CATEGORY_WORDS[token]);
  return category ? { category, words } : { words };
}

function countOf(text: string): number {
  const match = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|couple|a|an)\b/.exec(
    text,
  );
  if (!match?.[1]) return 1;
  return COUNT_WORDS[match[1]] ?? Number(match[1]);
}

export function classify(message: string): Intent {
  const text = message.toLowerCase().trim();
  if (/\b(clear|empty)\b.*\b(cart|bag|basket)\b/.test(text)) return { kind: 'clear' };
  if (/^(remove|take out|delete|drop)\b/.test(text)) {
    return { kind: 'remove', ...priceBounds(text), ...categoryAndWords(text) };
  }
  if (/^(add|put|buy|get|order)\b/.test(text)) {
    const { category, words } = categoryAndWords(text);
    return {
      kind: 'add',
      count: countOf(text),
      words,
      order: orderOf(text),
      ...(category ? { category } : {}),
    };
  }
  if (/\b(cart|bag|basket)\b/.test(text) && /\b(what|whats|show|list|in|total|view|have)\b/.test(text)) {
    return { kind: 'show' };
  }
  const { category, words } = categoryAndWords(text);
  const bounds = priceBounds(text);
  if (words.length > 0 || category || bounds.maxDollars !== undefined || bounds.minDollars !== undefined) {
    return { kind: 'search', words, order: orderOf(text), ...bounds, ...(category ? { category } : {}) };
  }
  return { kind: 'help' };
}

const HELP =
  'I can search the store, add or remove items, show your cart and empty it. Try "add two of the cheapest phones" or "do you have anything waterproof under 100?".';

function call(name: string, input: Record<string, unknown>): Step {
  return { kind: 'call', name, input };
}

function answer(text: string): Step {
  return { kind: 'answer', text };
}

function productsOf(done: Done): Array<Record<string, unknown>> {
  const products = done.data.products;
  return Array.isArray(products) ? products.filter(isRecord) : [];
}

function cartItemsOf(done: Done): Array<Record<string, unknown>> {
  const cart = done.data.cart;
  if (!isRecord(cart) || !Array.isArray(cart.items)) return [];
  return cart.items.filter(isRecord);
}

function cartTotalOf(done: Done): string {
  const cart = done.data.cart;
  return isRecord(cart) && typeof cart.total === 'string' ? cart.total : '';
}

export function plan(intent: Intent, done: Done[]): Step {
  const last = done.at(-1);
  if (last && !last.ok) return answer(`That did not work: ${last.message}`);

  switch (intent.kind) {
    case 'help':
      return answer(HELP);

    case 'show': {
      const [cart] = done;
      return cart ? answer(describeCart(cart)) : call('get_cart', {});
    }

    case 'clear':
      return done.length === 0 ? call('clear_cart', {}) : answer('Your cart is empty now.');

    case 'search': {
      const [results] = done;
      return results ? answer(describeSearch(results)) : call('search_products', searchInput(intent));
    }

    case 'add': {
      const [search, add] = done;
      if (!search) {
        if (intent.words.length === 0 && !intent.category)
          return answer('Tell me which product you want to add.');
        return call('search_products', {
          ...(intent.words.length > 0 ? { query: intent.words.join(' ') } : {}),
          ...(intent.category ? { category: intent.category } : {}),
          sort: intent.order,
          limit: 1,
        });
      }
      const found = productsOf(search)[0];
      if (!found || typeof found.id !== 'string') {
        return answer(`I could not find anything matching "${intent.words.join(' ') || intent.category}".`);
      }
      if (!add) return call('add_to_cart', { productId: found.id, quantity: intent.count });
      return answer(`Added ${intent.count} × ${String(found.name)}. Your cart total is ${cartTotalOf(add)}.`);
    }

    case 'remove': {
      const [cart, removal] = done;
      if (!cart) return call('get_cart', {});
      const matches = cartItemsOf(cart).filter((item) => matchesRemoval(item, intent));
      if (matches.length === 0) return answer('Nothing in your cart matches that.');
      if (!removal) return call('remove_from_cart', { productIds: matches.map((item) => item.productId) });
      return answer(`Removed ${matches.length} product(s). Your cart total is ${cartTotalOf(removal)}.`);
    }
  }
}

function matchesRemoval(item: Record<string, unknown>, intent: Extract<Intent, { kind: 'remove' }>): boolean {
  const price = typeof item.unitPriceCents === 'number' ? item.unitPriceCents : 0;
  if (intent.minDollars !== undefined || intent.maxDollars !== undefined) {
    const aboveMin = intent.minDollars === undefined || price > intent.minDollars * 100;
    const belowMax = intent.maxDollars === undefined || price < intent.maxDollars * 100;
    return aboveMin && belowMax;
  }
  if (intent.words.length > 0) {
    const nameWords = new Set(tokenise(String(item.name ?? '')));
    return intent.words.every((word) => nameWords.has(word));
  }
  return true;
}

function searchInput(intent: Extract<Intent, { kind: 'search' }>): Record<string, unknown> {
  return {
    ...(intent.words.length > 0 ? { query: intent.words.join(' ') } : {}),
    ...(intent.category ? { category: intent.category } : {}),
    ...(intent.minDollars !== undefined ? { minPrice: intent.minDollars } : {}),
    ...(intent.maxDollars !== undefined ? { maxPrice: intent.maxDollars } : {}),
    sort: intent.order,
    limit: 5,
  };
}

function describeSearch(done: Done): string {
  const products = productsOf(done);
  const total = typeof done.data.total === 'number' ? done.data.total : products.length;
  if (products.length === 0) {
    return 'Nothing in the store matches that. I can search by product words, a price, or both.';
  }
  const list = products
    .map(
      (product) =>
        `${String(product.name)} (${String(product.price)}${product.inStock === false ? ', sold out' : ''})`,
    )
    .join('; ');
  const shown = total > products.length ? `, showing ${products.length}` : '';
  return `I found ${total} matching product(s)${shown}: ${list}.`;
}

function describeCart(done: Done): string {
  const items = cartItemsOf(done);
  if (items.length === 0) return 'Your cart is empty.';
  const lines = items.map(
    (item) => `${String(item.quantity)} × ${String(item.name)} (${String(item.lineTotal)})`,
  );
  return `In your cart: ${lines.join('; ')}. Total ${cartTotalOf(done)}.`;
}

// Reads the current turn: the shopper's last message, and each tool call the assistant made
// since, paired with its result.
function readTurn(messages: readonly Message[]): { intent: string; done: Done[] } {
  const start = messages.findLastIndex(
    (message) => message.role === 'user' && typeof message.content === 'string',
  );
  const intent = start === -1 ? '' : String(messages[start]?.content);
  const results = new Map<string, ToolResultBlock>();
  const uses: ToolUseBlock[] = [];

  for (const message of messages.slice(start + 1)) {
    if (typeof message.content === 'string') continue;
    for (const block of message.content) {
      if (block.type === 'tool_use') uses.push(block as ToolUseBlock);
      if (block.type === 'tool_result') results.set(block.tool_use_id, block as ToolResultBlock);
    }
  }

  const done = uses.flatMap((use): Done[] => {
    const result = results.get(use.id);
    return result ? [{ name: use.name, ...readOutcome(result) }] : [];
  });
  return { intent, done };
}

function readOutcome(result: ToolResultBlock): Omit<Done, 'name'> {
  const text = typeof result.content === 'string' ? result.content : '';
  const parsed: unknown = JSON.parse(text);
  if (isRecord(parsed) && parsed.ok === true && isRecord(parsed.data)) {
    return { ok: true, data: parsed.data, message: '' };
  }
  const error = isRecord(parsed) && isRecord(parsed.error) ? parsed.error : {};
  return {
    ok: false,
    data: {},
    message: typeof error.message === 'string' ? error.message : 'unknown error',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createOfflineProvider(): ModelProvider {
  return {
    name: 'offline',
    estimateCostUsd: () => 0,
    async turn(request): Promise<ModelTurn> {
      const { intent, done } = readTurn(request.messages);
      const step = plan(classify(intent), done);
      if (step.kind === 'call') {
        return {
          content: [
            {
              type: 'tool_use',
              id: `offline_${done.length + 1}`,
              name: step.name,
              input: step.input,
              caller: { type: 'direct' },
            },
          ],
          stopReason: 'tool_use',
          inputTokens: 0,
          outputTokens: 0,
        };
      }
      request.onText(step.text);
      return {
        content: [{ type: 'text', text: step.text, citations: null }],
        stopReason: 'end_turn',
        inputTokens: 0,
        outputTokens: 0,
      };
    },
  };
}

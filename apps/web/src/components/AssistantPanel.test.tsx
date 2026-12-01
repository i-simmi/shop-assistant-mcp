// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AssistantApi, EventHandler } from '../api/assistant';
import type { AssistantEvent, ApiCart } from '../api/schemas';
import { AssistantPanel } from './AssistantPanel';

const CART_ID = 'cart-test-0001';

const cart: ApiCart = {
  cartId: CART_ID,
  items: [
    {
      productId: 'zephyr-a10',
      name: 'Zephyr A10',
      quantity: 2,
      unitPrice: '$129.00',
      unitPriceCents: 12900,
      stock: 40,
      lineTotal: '$258.00',
    },
  ],
  totalQuantity: 2,
  total: '$258.00',
  totalCents: 25800,
};

function scripted(
  turns: AssistantEvent[][],
): AssistantApi & { send: ReturnType<typeof vi.fn>; confirm: ReturnType<typeof vi.fn> } {
  let next = 0;
  const play = async (onEvent: EventHandler) => {
    for (const event of turns[next] ?? []) onEvent(event);
    next += 1;
  };
  return {
    send: vi.fn(async (_cartId: string, _message: string, onEvent: EventHandler) => play(onEvent)),
    confirm: vi.fn(async (_cartId: string, _id: string, _approve: boolean, onEvent: EventHandler) =>
      play(onEvent),
    ),
  };
}

function renderPanel(assistant: AssistantApi) {
  const onCartChange = vi.fn();
  render(<AssistantPanel cartId={CART_ID} onCartChange={onCartChange} assistant={assistant} />);
  return { onCartChange };
}

describe('AssistantPanel', () => {
  it('shows the streamed reply, what the assistant did, and the new cart', async () => {
    const user = userEvent.setup();
    const assistant = scripted([
      [
        {
          type: 'tool',
          name: 'add_to_cart',
          input: { productId: 'zephyr-a10', quantity: 2 },
          ok: true,
          summary: 'cart updated',
        },
        { type: 'cart', cart },
        { type: 'text', delta: 'Added two ' },
        { type: 'text', delta: 'Zephyr A10s.' },
        { type: 'usage', inputTokens: 900, outputTokens: 60, costUsd: 0.00012 },
        { type: 'stop', reason: 'done' },
      ],
    ]);
    const { onCartChange } = renderPanel(assistant);

    await user.type(screen.getByLabelText('Message'), 'add two of the cheapest phones');
    await user.click(screen.getByRole('button', { name: 'send' }));

    expect(await screen.findByText('Added two Zephyr A10s.')).toBeInTheDocument();
    const trail = screen.getByRole('list', { name: 'Tool calls made by the assistant' });
    expect(within(trail).getByText('Added to your bag')).toBeInTheDocument();
    expect(onCartChange).toHaveBeenCalledWith([
      expect.objectContaining({ productId: 'zephyr-a10', priceCents: 12900, quantity: 2 }),
    ]);
    expect(await screen.findByText(/Last turn: 960 tokens/)).toBeInTheDocument();
    expect(assistant.send).toHaveBeenCalledWith(
      CART_ID,
      'add two of the cheapest phones',
      expect.any(Function),
      expect.any(AbortSignal),
    );
  });

  it('asks the shopper before a destructive change, then sends the decision back', async () => {
    const user = userEvent.setup();
    const assistant = scripted([
      [
        {
          type: 'confirm',
          toolUseId: 'clear-1',
          name: 'clear_cart',
          input: {},
          reason: 'This empties the whole cart.',
        },
        { type: 'stop', reason: 'awaiting_confirmation' },
      ],
      [
        { type: 'cart', cart: { ...cart, items: [], totalQuantity: 0, total: '$0.00', totalCents: 0 } },
        { type: 'text', delta: 'Your bag is empty.' },
        { type: 'stop', reason: 'done' },
      ],
    ]);
    const { onCartChange } = renderPanel(assistant);

    await user.type(screen.getByLabelText('Message'), 'empty my cart');
    await user.click(screen.getByRole('button', { name: 'send' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'Confirm this change?' });
    expect(within(dialog).getByText('This empties the whole cart.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Yes, do it' }));

    await waitFor(() =>
      expect(assistant.confirm).toHaveBeenCalledWith(
        CART_ID,
        'clear-1',
        true,
        expect.any(Function),
        expect.any(AbortSignal),
      ),
    );
    expect(await screen.findByText('Your bag is empty.')).toBeInTheDocument();
    expect(onCartChange).toHaveBeenLastCalledWith([]);
  });

  it('sends a refusal when the shopper declines', async () => {
    const user = userEvent.setup();
    const assistant = scripted([
      [
        {
          type: 'confirm',
          toolUseId: 'clear-1',
          name: 'clear_cart',
          input: {},
          reason: 'This empties the whole cart.',
        },
        { type: 'stop', reason: 'awaiting_confirmation' },
      ],
      [{ type: 'stop', reason: 'done' }],
    ]);
    renderPanel(assistant);

    await user.type(screen.getByLabelText('Message'), 'empty my cart');
    await user.click(screen.getByRole('button', { name: 'send' }));
    await user.click(await screen.findByRole('button', { name: 'No, leave it' }));

    await waitFor(() =>
      expect(assistant.confirm).toHaveBeenCalledWith(
        CART_ID,
        'clear-1',
        false,
        expect.any(Function),
        expect.any(AbortSignal),
      ),
    );
  });

  it('shows the server error in the conversation rather than failing silently', async () => {
    const user = userEvent.setup();
    const assistant = scripted([
      [
        {
          type: 'error',
          code: 'model_unavailable',
          message: 'The assistant is unavailable right now. Try again.',
        },
        { type: 'stop', reason: 'done' },
      ],
    ]);
    renderPanel(assistant);

    await user.type(screen.getByLabelText('Message'), 'hello');
    await user.click(screen.getByRole('button', { name: 'send' }));
    expect(await screen.findByText('The assistant is unavailable right now. Try again.')).toBeInTheDocument();
  });

  it('does not send an empty message', async () => {
    const user = userEvent.setup();
    const assistant = scripted([]);
    renderPanel(assistant);
    expect(screen.getByRole('button', { name: 'send' })).toBeDisabled();
    await user.type(screen.getByLabelText('Message'), '   ');
    expect(assistant.send).not.toHaveBeenCalled();
  });
});

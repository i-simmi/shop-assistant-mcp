// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CartApi } from '../api/client';
import type { ApiCart } from '../api/schemas';
import { CartProvider } from '../cart/CartContext';
import { CartContainer } from './CartContainer';

const CART_ID = 'cart-test-0001';

function cartWith(lines: ApiCart['items']): ApiCart {
  const totalCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
  return {
    cartId: CART_ID,
    items: lines,
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
    total: `$${(totalCents / 100).toFixed(2)}`,
    totalCents,
  };
}

const phoneLine: ApiCart['items'][number] = {
  productId: 'nova-pulse-9',
  name: 'Nova Pulse 9',
  quantity: 2,
  unitPrice: '$699.00',
  unitPriceCents: 69900,
  stock: 2,
  lineTotal: '$1,398.00',
};

function fakeApi(initial: ApiCart): CartApi {
  const empty = cartWith([]);
  return {
    getCart: vi.fn(async () => initial),
    addItem: vi.fn(async () => initial),
    setQuantity: vi.fn(async () => initial),
    removeItem: vi.fn(async () => empty),
    clear: vi.fn(async () => empty),
  };
}

function renderCart(api: CartApi) {
  return render(
    <CartProvider api={api} cartId={CART_ID}>
      <CartContainer />
    </CartProvider>,
  );
}

describe('CartContainer', () => {
  it('says the bag is empty when the server has no lines', async () => {
    renderCart(fakeApi(cartWith([])));
    expect(await screen.findByText('is currently empty')).toBeInTheDocument();
  });

  it('lists each line with its price and the cart total', async () => {
    renderCart(fakeApi(cartWith([phoneLine])));
    const item = await screen.findByRole('article');
    expect(within(item).getByRole('heading', { name: 'Nova Pulse 9' })).toBeInTheDocument();
    expect(within(item).getByText('$1,398.00', { selector: 'p.line-total' })).toBeInTheDocument();
    expect(screen.getByText('$1,398.00', { selector: '.cart-total span' })).toBeInTheDocument();
  });

  it('stops the plus button at the stock on hand', async () => {
    renderCart(fakeApi(cartWith([phoneLine])));
    expect(await screen.findByRole('button', { name: 'Add one Nova Pulse 9' })).toBeDisabled();
  });

  it('removes a line through the server and then shows the empty bag', async () => {
    const user = userEvent.setup();
    const api = fakeApi(cartWith([phoneLine]));
    renderCart(api);
    await user.click(await screen.findByRole('button', { name: 'Remove Nova Pulse 9 from your bag' }));

    await waitFor(() => expect(api.removeItem).toHaveBeenCalledWith(CART_ID, 'nova-pulse-9'));
    expect(await screen.findByText('is currently empty')).toBeInTheDocument();
  });

  it('asks before emptying the bag, and empties it only when the shopper agrees', async () => {
    const user = userEvent.setup();
    const api = fakeApi(cartWith([phoneLine]));
    renderCart(api);
    await user.click(await screen.findByRole('button', { name: 'clear cart' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Empty your bag?' });
    expect(api.clear).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Keep my items' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'clear cart' }));
    await user.click(screen.getByRole('button', { name: 'Empty bag' }));
    await waitFor(() => expect(api.clear).toHaveBeenCalledWith(CART_ID));
  });
});

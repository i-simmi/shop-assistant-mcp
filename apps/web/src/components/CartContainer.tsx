import { useState } from 'react';
import { getTotals } from '@shop/store/cart';
import { formatCents } from '@shop/store/money';
import { useCart } from '../cart/CartContext';
import { ConfirmDialog } from './ConfirmDialog';
import { CartItem } from './CartItem';

export function CartContainer() {
  const { cart, loading, error, clear, dismissError } = useCart();
  const [confirmingClear, setConfirmingClear] = useState(false);
  const lines = [...cart.values()];
  const { totalCents } = getTotals(cart);

  return (
    <section className="cart" aria-labelledby="cart-title">
      <header>
        <h2 id="cart-title">your bag</h2>
      </header>

      {loading && (
        <p role="status" className="cart-status">
          Loading your bag…
        </p>
      )}
      {error && (
        <p role="alert" className="cart-error">
          {error}{' '}
          <button type="button" className="link-button" onClick={dismissError}>
            dismiss
          </button>
        </p>
      )}

      {lines.length === 0 ? (
        <h4 className="cart-empty">is currently empty</h4>
      ) : (
        <>
          <div>
            {lines.map((line) => (
              <CartItem key={line.productId} item={line} />
            ))}
          </div>
          <footer>
            <hr />
            <h5 className="cart-total">
              total <span>{formatCents(totalCents)}</span>
            </h5>
            <button type="button" className="btn btn-hipster" onClick={() => setConfirmingClear(true)}>
              clear cart
            </button>
          </footer>
        </>
      )}

      <ConfirmDialog
        open={confirmingClear}
        title="Empty your bag?"
        message="Every item will be removed from your bag."
        confirmLabel="Empty bag"
        cancelLabel="Keep my items"
        onConfirm={() => {
          setConfirmingClear(false);
          clear();
        }}
        onCancel={() => setConfirmingClear(false)}
      />
    </section>
  );
}

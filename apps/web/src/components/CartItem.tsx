import { FaChevronDown, FaChevronUp } from 'react-icons/fa';
import type { CartItem as CartLine } from '@shop/store/cart';
import { formatCents } from '@shop/store/money';
import { useCart } from '../cart/CartContext';

interface CartItemProps {
  readonly item: CartLine;
}

export function CartItem({ item }: CartItemProps) {
  const { increase, decrease, remove } = useCart();
  const lineTotal = formatCents(item.priceCents * item.quantity);
  const atStockLimit = item.quantity >= item.stock;

  return (
    <article className="cart-item">
      <div>
        <h5>{item.name}</h5>
        <span className="item-price">{formatCents(item.priceCents)} each</span>
        <button
          type="button"
          className="remove-btn"
          onClick={() => remove(item.productId)}
          aria-label={`Remove ${item.name} from your bag`}
        >
          remove
        </button>
      </div>
      <div className="quantity-controls">
        <button
          type="button"
          className="amount-btn"
          onClick={() => increase(item.productId)}
          disabled={atStockLimit}
          aria-label={`Add one ${item.name}`}
        >
          <FaChevronUp className="amount-icon" aria-hidden="true" />
        </button>
        <span className="amount" aria-label={`Quantity of ${item.name}`}>
          {item.quantity}
        </span>
        <button
          type="button"
          className="amount-btn"
          onClick={() => decrease(item.productId)}
          aria-label={`Remove one ${item.name}`}
        >
          <FaChevronDown className="amount-icon" aria-hidden="true" />
        </button>
      </div>
      <p className="line-total">{lineTotal}</p>
    </article>
  );
}

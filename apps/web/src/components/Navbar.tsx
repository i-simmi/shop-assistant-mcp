import { FaCartPlus } from 'react-icons/fa';
import { getTotals } from '@shop/store/cart';
import { useCart } from '../cart/CartContext';

export function Navbar() {
  const { cart } = useCart();
  const { totalQuantity } = getTotals(cart);

  return (
    <nav aria-label="Main">
      <div className="nav-center">
        <h4>Shop Assistant</h4>
        <div className="nav-container">
          <FaCartPlus className="cart-icon" aria-hidden="true" />
          <div className="amount-container">
            <p className="total-amount" aria-label={`${totalQuantity} items in your bag`}>
              {totalQuantity}
            </p>
          </div>
        </div>
      </div>
    </nav>
  );
}

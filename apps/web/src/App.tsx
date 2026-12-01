import { AssistantPanel } from './components/AssistantPanel';
import { CartContainer } from './components/CartContainer';
import { Navbar } from './components/Navbar';
import { useCart } from './cart/CartContext';
import { ProductGrid } from './products/ProductGrid';

export default function App() {
  const { cartId, show } = useCart();

  return (
    <>
      <Navbar />
      <main className="layout">
        <section className="catalogue" aria-labelledby="catalogue-title">
          <h2 id="catalogue-title">the shop</h2>
          <ProductGrid />
        </section>
        <aside className="sidebar">
          <CartContainer />
          <AssistantPanel cartId={cartId} onCartChange={show} />
        </aside>
      </main>
    </>
  );
}

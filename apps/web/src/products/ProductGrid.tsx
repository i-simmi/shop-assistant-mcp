import { useState } from 'react';
import { CATEGORIES } from '@shop/store/catalogue';
import type { ProductFilters } from '../api/client';
import type { Product } from '../api/schemas';
import { useCart } from '../cart/CartContext';
import { useProducts } from './useProducts';

const SORT_LABELS: Record<string, string> = {
  relevance: 'Best match',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  name: 'Name',
};

export function ProductGrid() {
  const [filters, setFilters] = useState<ProductFilters>({ sort: 'relevance' });
  const { products, total, loading, error } = useProducts(filters);
  const { add } = useCart();

  return (
    <div className="catalogue-body">
      <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
        <label>
          Search
          <input
            type="search"
            value={filters.query ?? ''}
            onChange={(event) => setFilters({ ...filters, query: event.target.value || undefined })}
            placeholder="for example, waterproof"
          />
        </label>
        <label>
          Shelf
          <select
            value={filters.category ?? ''}
            onChange={(event) => setFilters({ ...filters, category: event.target.value || undefined })}
          >
            <option value="">All shelves</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sort
          <select
            value={filters.sort}
            onChange={(event) => setFilters({ ...filters, sort: event.target.value })}
          >
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Highest price (dollars)
          <input
            type="number"
            min={0}
            step={1}
            value={filters.maxPrice ?? ''}
            onChange={(event) => {
              const value = event.target.valueAsNumber;
              setFilters({ ...filters, maxPrice: Number.isNaN(value) ? undefined : value });
            }}
          />
        </label>
      </form>

      <p role="status" className="result-count">
        {loading ? 'Searching…' : `${total} product${total === 1 ? '' : 's'}`}
      </p>
      {error && (
        <p role="alert" className="cart-error">
          {error}
        </p>
      )}

      <ul className="product-grid">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} onAdd={() => add(product)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProductCard({ product, onAdd }: { product: Product; onAdd: () => void }) {
  return (
    <article className="product-card">
      <h3>{product.name}</h3>
      <p className="product-meta">
        {product.category}
        {product.tags.length > 0 && ` · ${product.tags.join(', ')}`}
      </p>
      <p className="product-description">{product.description}</p>
      <div className="product-footer">
        <p className="product-price">{product.price}</p>
        <p className={product.inStock ? 'stock' : 'stock sold-out'}>
          {product.inStock ? `${product.stock} in stock` : 'Sold out'}
        </p>
        <button
          type="button"
          className="btn"
          onClick={onAdd}
          disabled={!product.inStock}
          aria-label={`Add ${product.name} to your bag`}
        >
          add to bag
        </button>
      </div>
    </article>
  );
}

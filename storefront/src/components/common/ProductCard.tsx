import { Link } from 'react-router-dom'
import type { ProductCardData } from '../../types/catalog'
import { mediaUrl } from '../../utils/url'
import { PriceDisplay } from './PriceDisplay'
import { StarRating } from './StarRating'
import { WishlistButton } from './WishlistButton'

export function ProductCard({ product }: { product: ProductCardData }) {
  const image = mediaUrl(product.imageUrl)
  const hover = mediaUrl(product.hoverImageUrl)
  const href = `/product/${product.slug}`
  const badge = !product.inStock ? 'Sold out' : product.newArrival ? 'New' : null
  const swatches = product.colors.slice(0, 5)

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[3/4] overflow-hidden bg-beige">
        <Link to={href} aria-hidden="true" tabIndex={-1} className="block h-full w-full">
          {image ? (
            <img
              src={image}
              alt=""
              width={600}
              height={800}
              loading="lazy"
              className="h-full w-full object-cover transition-opacity duration-500"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-serif text-lg text-muted">{product.name}</span>
          )}
          {hover ? (
            <img
              src={hover}
              alt=""
              width={600}
              height={800}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-within:opacity-100"
            />
          ) : null}
        </Link>
        {badge ? (
          <span className="absolute left-3 top-3 bg-brand-white px-2 py-1 text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-charcoal">
            {badge}
          </span>
        ) : null}
        <WishlistButton productId={product.id} productName={product.name} className="absolute right-3 top-3" />
      </div>
      <div className="mt-4 flex flex-1 flex-col gap-1.5">
        {product.categoryName ? <p className="text-[0.6875rem] uppercase tracking-[0.16em] text-muted">{product.categoryName}</p> : null}
        <h3 className="font-serif text-xl leading-snug text-charcoal">
          <Link to={href} className="hover:underline hover:underline-offset-4">
            {product.name}
          </Link>
        </h3>
        <PriceDisplay price={product.price} mrp={product.mrp} discountPct={product.discountPct} />
        {product.reviewCount && product.avgRating ? <StarRating rating={product.avgRating} count={product.reviewCount} size={12} /> : null}
        {swatches.length > 0 ? (
          <ul className="mt-1 flex items-center gap-1.5" aria-label="Available colours">
            {swatches.map((c) => (
              <li key={c.id}>
                <span
                  title={c.name}
                  role="img"
                  aria-label={c.name}
                  className="block h-3 w-3 rounded-full border border-nude"
                  style={{ backgroundColor: c.hexCode }}
                />
              </li>
            ))}
            {product.colors.length > swatches.length ? <li className="text-xs text-muted">+{product.colors.length - swatches.length}</li> : null}
          </ul>
        ) : null}
      </div>
    </article>
  )
}

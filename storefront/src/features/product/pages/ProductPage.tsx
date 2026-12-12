import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { catalogApi } from '../../../api/catalog'
import { useSiteConfig } from '../../../app/siteConfigContext'
import { ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { PriceDisplay } from '../../../components/common/PriceDisplay'
import { ProductGrid } from '../../../components/common/ProductGrid'
import { QuantitySelector } from '../../../components/common/QuantitySelector'
import { Seo } from '../../../components/common/Seo'
import { SizeSelector } from '../../../components/common/SizeSelector'
import { StarRating } from '../../../components/common/StarRating'
import { WishlistButton } from '../../../components/common/WishlistButton'
import NotFoundPage from '../../../components/layout/NotFoundPage'
import { useAsync } from '../../../hooks/useAsync'
import type { ProductDetail } from '../../../types/catalog'
import { cn } from '../../../utils/cn'
import { useAddToCart } from '../../cart/hooks'
import { ColorSelector } from '../components/ColorSelector'
import { ProductGallery } from '../components/ProductGallery'
import { ReviewsSection } from '../components/ReviewsSection'
import {
  colorAvailable,
  DEFAULT_MAX_QTY,
  defaultSelection,
  findVariant,
  galleryImages,
  sizeChoices,
  stockLabel,
  validateSelection,
  type SelectionErrors,
} from '../selection'
import { buildProductJsonLd } from '../structuredData'

function ProductSkeleton() {
  return (
    <div className="container-page grid gap-10 py-10 lg:grid-cols-2 lg:py-14" role="status" aria-label="Loading product">
      <Skeleton className="aspect-[3/4] w-full" />
      <div className="space-y-4">
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  )
}

function Details({ title, children }: { title: string; children: string }) {
  return (
    <details className="group border-b border-nude/60 py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium uppercase tracking-[0.18em] text-charcoal">
        {title}
        <span aria-hidden="true" className="text-lg font-normal transition-transform duration-200 group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-charcoal">{children}</p>
    </details>
  )
}

function ProductView({ product }: { product: ProductDetail }) {
  const { config } = useSiteConfig()
  const initial = useMemo(() => defaultSelection(product), [product])
  const [size, setSize] = useState<string | null>(initial.size)
  const [colorId, setColorId] = useState<number | null>(initial.colorId)
  const [quantity, setQuantity] = useState(1)
  const [errors, setErrors] = useState<SelectionErrors>({})
  const [added, setAdded] = useState(false)
  const { addToCart, isAdding, error: addError, reset } = useAddToCart()
  const related = useAsync((signal) => catalogApi.related(product.slug, 8, signal), [product.slug])

  const variant = findVariant(product, size, colorId)
  const maxQty = variant ? Math.max(1, variant.availableQty) : DEFAULT_MAX_QTY
  // The picked quantity can exceed the stock of a newly chosen size/colour: always use the capped value.
  const qty = Math.min(quantity, maxQty)
  const stock = stockLabel(product, variant)
  const images = galleryImages(product, colorId)
  const price = variant?.price ?? product.price
  const mrp = variant?.mrp ?? product.mrp
  const discountPct = variant?.discountPct ?? product.discountPct
  const soldOut = stock.tone === 'out'
  const colorName = product.colors.find((c) => c.id === colorId)?.name

  const touch = () => {
    setErrors({})
    setAdded(false)
    reset()
  }

  const selectSize = (label: string) => {
    touch()
    setSize(label)
  }
  const selectColor = (id: number) => {
    touch()
    setColorId(id)
    // A size that has no stock in the new colour is cleared so the visitor picks again.
    if (size && !product.variants.some((v) => v.colorId === id && v.sizeLabel === size && v.inStock)) setSize(null)
  }

  const onAdd = async () => {
    setAdded(false)
    reset()
    const found = validateSelection(product, { size, colorId })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const chosen = findVariant(product, size, colorId)
    if (!chosen) return
    const result = await addToCart({
      variantId: chosen.id,
      quantity: qty,
      maxQuantity: chosen.availableQty,
      snapshot: {
        productName: product.name,
        slug: product.slug,
        imageUrl: images[0]?.url,
        size: chosen.sizeLabel,
        color: chosen.colorName,
        unitPrice: chosen.price,
        mrp: chosen.mrp,
      },
    })
    if (result.ok) setAdded(true)
  }

  return (
    <div className="container-page py-8 lg:py-12">
      <Seo
        title={product.name}
        description={product.description?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || undefined}
        path={`/product/${product.slug}`}
        image={product.images[0]?.url}
        type="product"
        jsonLd={buildProductJsonLd(product, config.brand.name)}
      />

      <nav aria-label="Breadcrumb" className="mb-8 text-xs text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link to="/" className="hover:text-charcoal">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          {product.category ? (
            <>
              <li>
                <Link to={`/shop?category=${encodeURIComponent(product.category.slug)}`} className="hover:text-charcoal">
                  {product.category.name}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
            </>
          ) : null}
          <li aria-current="page" className="text-charcoal">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <ProductGallery key={images.map((i) => i.id).join(',')} images={images} productName={product.name} />

        <div>
          {product.category ? <p className="text-xs uppercase tracking-[0.18em] text-muted">{product.category.name}</p> : null}
          <h1 className="mt-2 font-serif text-4xl leading-tight text-charcoal lg:text-5xl">{product.name}</h1>
          <p className="mt-2 text-xs text-muted">
            SKU: <span>{variant?.sku ?? product.sku}</span>
          </p>
          {product.reviewCount && product.avgRating ? (
            <p className="mt-3">
              <StarRating rating={product.avgRating} count={product.reviewCount} size={16} />
            </p>
          ) : null}
          <PriceDisplay className="mt-5" price={price} mrp={mrp} discountPct={discountPct} size="lg" />
          <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

          <p
            className={cn('mt-5 text-sm', stock.tone === 'out' ? 'text-danger' : stock.tone === 'low' ? 'text-charcoal' : 'text-success')}
            data-testid="stock-status"
          >
            {stock.text}
          </p>

          <div className="mt-8 space-y-7">
            {product.colors.length > 0 ? (
              <ColorSelector
                colors={product.colors}
                value={colorId}
                onChange={selectColor}
                isAvailable={(id) => colorAvailable(product, id, size)}
                error={errors.color}
              />
            ) : null}
            {product.sizes.length > 0 ? (
              <SizeSelector sizes={sizeChoices(product, colorId)} value={size} onChange={selectSize} error={errors.size} />
            ) : null}
            <QuantitySelector value={qty} max={maxQty} onChange={(q) => setQuantity(q)} disabled={soldOut} />
          </div>

          {errors.variant ? (
            <p role="alert" className="field-error mt-4">
              {errors.variant}
            </p>
          ) : null}
          {addError ? (
            <p role="alert" className="field-error mt-4">
              {addError}
            </p>
          ) : null}
          {added ? (
            <p role="status" className="mt-4 text-sm text-success">
              Added to your bag{colorName ? ` (${colorName}${size ? `, ${size}` : ''})` : ''}.
            </p>
          ) : null}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={onAdd} disabled={soldOut || isAdding} className="btn btn-primary flex-1">
              {soldOut ? 'Out of stock' : isAdding ? 'Adding...' : 'Add to bag'}
            </button>
            <WishlistButton productId={product.id} productName={product.name} variant="full" className="sm:w-60" />
          </div>

          <div className="mt-10 border-t border-nude/60">
            {product.description ? <Details title="Description">{product.description}</Details> : null}
            {product.fabric ? <Details title="Fabric">{product.fabric}</Details> : null}
            {product.careInstructions ? <Details title="Care instructions">{product.careInstructions}</Details> : null}
          </div>
        </div>
      </div>

      {related.data && related.data.length > 0 ? (
        <section aria-labelledby="related-heading" className="mt-20 border-t border-nude/60 pt-14">
          <h2 id="related-heading" className="mb-10 font-serif text-3xl text-charcoal">
            You may also like
          </h2>
          <ProductGrid products={related.data.slice(0, 4)} />
        </section>
      ) : null}

      <ReviewsSection slug={product.slug} avgRating={product.avgRating} reviewCount={product.reviewCount} />
    </div>
  )
}

export default function ProductPage() {
  const { slug = '' } = useParams()
  const { data, error, loading, reload } = useAsync((signal) => catalogApi.product(slug, signal), [slug])

  if (error?.status === 404) return <NotFoundPage />
  if (error) {
    return (
      <div className="container-page py-16">
        <ErrorBanner message={error.message} onRetry={reload} />
      </div>
    )
  }
  if (loading || !data) return <ProductSkeleton />
  return <ProductView key={data.id} product={data} />
}

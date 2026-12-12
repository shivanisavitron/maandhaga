import type { ProductDetail } from '../../types/catalog'
import { absoluteUrl, mediaUrl } from '../../utils/url'

function plainText(html: string | undefined): string | undefined {
  const text = html?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return text ? text.slice(0, 500) : undefined
}

/** schema.org Product (+ Offer, + AggregateRating when reviewed) for the product page JSON-LD. */
export function buildProductJsonLd(product: ProductDetail, brandName: string): Record<string, unknown> {
  const images = product.images.map((i) => mediaUrl(i.url)).filter((u): u is string => Boolean(u)).map((u) => (u.startsWith('http') ? u : absoluteUrl(u)))
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku,
    description: plainText(product.description) ?? product.name,
    brand: { '@type': 'Brand', name: brandName },
    offers: {
      '@type': 'Offer',
      url: absoluteUrl(`/product/${product.slug}`),
      priceCurrency: 'INR',
      price: product.price.toFixed(2),
      availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  }
  if (images.length > 0) data.image = images
  if (product.category) data.category = product.category.name
  if (product.fabric) data.material = product.fabric
  if (product.reviewCount && product.avgRating) {
    data.aggregateRating = { '@type': 'AggregateRating', ratingValue: product.avgRating.toFixed(1), reviewCount: product.reviewCount }
  }
  return data
}

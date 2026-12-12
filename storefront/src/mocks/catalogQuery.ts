/** `GET /products` filtering, sorting and paging (docs/api/catalog.md) over the static catalogue. */
import type { ProductCardData } from '../types/catalog'
import { CATEGORIES, PRODUCTS, type CatalogProduct } from './catalogData'
import { badRequest } from './errors'
import { pageOf } from './mockHttp'
import { availableOf, productCard, type Stock } from './views'

const SORTS = ['newest', 'price_asc', 'price_desc', 'popular']

function list(query: URLSearchParams, name: string): string[] {
  return query
    .getAll(name)
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean)
}

export function searchText(p: CatalogProduct): string {
  return `${p.name} ${p.description}`.toLowerCase()
}

export function queryProducts(query: URLSearchParams, stock: Stock) {
  const q = (query.get('q') ?? '').trim().toLowerCase().slice(0, 100)
  const category = query.get('category')
  const minPrice = query.has('minPrice') ? Number(query.get('minPrice')) : undefined
  const maxPrice = query.has('maxPrice') ? Number(query.get('maxPrice')) : undefined
  const sizes = list(query, 'size').map((s) => s.toLowerCase())
  const colors = list(query, 'color').map((c) => c.toLowerCase())
  const onlyInStock = query.get('inStock') === 'true'
  const sort = query.get('sort')
  const page = Math.max(0, Number(query.get('page') ?? 0) || 0)
  const limit = Math.min(100, Math.max(1, Number(query.get('limit') ?? 12) || 12))

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) throw badRequest('INVALID_PRICE_RANGE', 'minPrice must not be greater than maxPrice.')
  if (sort && !SORTS.includes(sort)) throw badRequest('INVALID_SORT', `Unknown sort "${sort}".`)

  const categoryId = category ? CATEGORIES.find((c) => c.slug === category)?.id : undefined
  const words = q.split(/\s+/).filter(Boolean)

  let found = PRODUCTS.filter((p) => {
    if (category && p.categoryId !== categoryId) return false
    if (minPrice !== undefined && p.salePrice < minPrice) return false
    if (maxPrice !== undefined && p.salePrice > maxPrice) return false
    if (words.length > 0) {
      const text = searchText(p)
      if (!words.every((w) => text.includes(w))) return false
    }
    // The SAME variant must satisfy size, colour and stock together.
    if (sizes.length > 0 || colors.length > 0 || onlyInStock) {
      return p.variants.some(
        (v) =>
          (sizes.length === 0 || sizes.includes(v.sizeLabel.toLowerCase())) &&
          (colors.length === 0 || colors.includes(v.colorName.toLowerCase())) &&
          (!onlyInStock || availableOf(stock, v.id) > 0),
      )
    }
    return true
  })

  const byNewest = (a: CatalogProduct, b: CatalogProduct) => b.createdAt.localeCompare(a.createdAt)
  const bySold = (a: CatalogProduct, b: CatalogProduct) => b.soldCount - a.soldCount
  if (sort === 'price_asc') found = found.sort((a, b) => a.salePrice - b.salePrice || bySold(a, b))
  else if (sort === 'price_desc') found = found.sort((a, b) => b.salePrice - a.salePrice || bySold(a, b))
  else if (sort === 'popular') found = found.sort(bySold)
  else if (sort === 'newest' || words.length === 0) found = found.sort(byNewest)
  else {
    // Relevance: every word in the name first, then best sellers.
    const inName = (p: CatalogProduct) => (words.every((w) => p.name.toLowerCase().includes(w)) ? 0 : 1)
    found = found.sort((a, b) => inName(a) - inName(b) || bySold(a, b))
  }

  const cards: ProductCardData[] = found.map((p) => productCard(p, stock))
  return pageOf(cards, page, limit)
}

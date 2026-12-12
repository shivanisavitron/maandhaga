import type { ProductQuery, ProductSort } from '../../types/catalog'

/** Products per page on the shop page (`limit` of GET /products). */
export const SHOP_PAGE_SIZE = 12

export const SORT_VALUES: readonly ProductSort[] = ['newest', 'price_asc', 'price_desc', 'popular']

/**
 * Shop filters as they live in the URL, e.g. `/shop?category=kurtis&size=M,L&color=Red&minPrice=500&sort=price_asc&page=2`.
 * The URL page is 1-based (`page=2` is the second page); the API page is 0-based (see toProductQuery).
 * `sort` is null when the visitor has not picked one, so the server default applies (relevance with `q`, else newest).
 */
export interface ShopState {
  q: string
  category: string
  minPrice: number | null
  maxPrice: number | null
  sizes: string[]
  colors: string[]
  inStock: boolean
  sort: ProductSort | null
  page: number
}

export const EMPTY_SHOP_STATE: ShopState = {
  q: '',
  category: '',
  minPrice: null,
  maxPrice: null,
  sizes: [],
  colors: [],
  inStock: false,
  sort: null,
  page: 1,
}

function list(value: string | null): string[] {
  return (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
}

function amount(value: string | null): number | null {
  if (value === null || value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function parseShopParams(params: URLSearchParams): ShopState {
  const sort = params.get('sort')
  const page = Number.parseInt(params.get('page') ?? '1', 10)
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    category: (params.get('category') ?? '').trim(),
    minPrice: amount(params.get('minPrice')),
    maxPrice: amount(params.get('maxPrice')),
    sizes: list(params.get('size')),
    colors: list(params.get('color')),
    inStock: params.get('inStock') === 'true',
    sort: SORT_VALUES.includes(sort as ProductSort) ? (sort as ProductSort) : null,
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  }
}

/** Default values are left out so the URL stays short and shareable. */
export function toSearchParams(state: ShopState): URLSearchParams {
  const p = new URLSearchParams()
  if (state.q) p.set('q', state.q)
  if (state.category) p.set('category', state.category)
  if (state.minPrice !== null) p.set('minPrice', String(state.minPrice))
  if (state.maxPrice !== null) p.set('maxPrice', String(state.maxPrice))
  if (state.sizes.length) p.set('size', state.sizes.join(','))
  if (state.colors.length) p.set('color', state.colors.join(','))
  if (state.inStock) p.set('inStock', 'true')
  if (state.sort) p.set('sort', state.sort)
  if (state.page > 1) p.set('page', String(state.page))
  return p
}

/** GET /products query: `limit` is the page size, `size` the size-label filter, `page` 0-based. */
export function toProductQuery(state: ShopState, limit = SHOP_PAGE_SIZE): ProductQuery {
  return {
    q: state.q || undefined,
    category: state.category || undefined,
    minPrice: state.minPrice ?? undefined,
    maxPrice: state.maxPrice ?? undefined,
    size: state.sizes.length ? state.sizes : undefined,
    color: state.colors.length ? state.colors : undefined,
    inStock: state.inStock || undefined,
    sort: state.sort ?? undefined,
    page: state.page - 1,
    limit,
  }
}

/** Number of filters applied (not counting search text, sort or page). */
export function activeFilterCount(state: ShopState): number {
  return (
    (state.category ? 1 : 0) +
    (state.minPrice !== null || state.maxPrice !== null ? 1 : 0) +
    state.sizes.length +
    state.colors.length +
    (state.inStock ? 1 : 0)
  )
}

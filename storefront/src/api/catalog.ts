import type { PageResponse } from '../types/api'
import type {
  CategoryNode,
  HomeData,
  ProductCardData,
  ProductDetail,
  ProductFilterOptions,
  ProductQuery,
  ProductSuggestion,
  Review,
} from '../types/catalog'
import { api, cleanParams } from './client'

export const catalogApi = {
  home: (signal?: AbortSignal) => api.get<HomeData>('/home', undefined, signal),
  categories: (signal?: AbortSignal) => api.get<CategoryNode[]>('/categories', undefined, signal),
  filters: (signal?: AbortSignal) => api.get<ProductFilterOptions>('/products/filters', undefined, signal),
  /** `page` is 0-based, the page size parameter is `limit`; `size` is the size-label filter. */
  products: (query: ProductQuery, signal?: AbortSignal) =>
    api.get<PageResponse<ProductCardData>>('/products', cleanParams({ ...query }), signal),
  suggest: (q: string, signal?: AbortSignal) => api.get<ProductSuggestion[]>('/products/suggest', { q }, signal),
  product: (slug: string, signal?: AbortSignal) => api.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`, undefined, signal),
  related: (slug: string, limit = 8, signal?: AbortSignal) =>
    api.get<ProductCardData[]>(`/products/${encodeURIComponent(slug)}/related`, { limit }, signal),
  reviews: (slug: string, page = 0, size = 10, signal?: AbortSignal) =>
    api.get<PageResponse<Review>>(`/products/${encodeURIComponent(slug)}/reviews`, { page, size }, signal),
}

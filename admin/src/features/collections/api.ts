import { api } from '../../api/client'
import { blankToNull, mediaUrlError } from '../settings/shared/validators'

/** docs/api/cms.md, Collections. */
export interface Collection {
  id: number
  name: string
  slug: string
  description?: string
  imageUrl?: string
  sortOrder: number
  active: boolean
  productCount: number
  createdAt: string
  updatedAt: string
}

export interface CollectionRequest {
  name: string
  slug: string | null
  description: string | null
  imageUrl: string | null
  sortOrder?: number | null
  active: boolean
}

export interface CollectionProduct {
  productId: number
  name: string
  slug: string
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'
  sortOrder: number
}

export const collectionsApi = {
  list: (signal?: AbortSignal) => api.get<Collection[]>('/admin/cms/collections', undefined, signal),
  create: (input: CollectionRequest) => api.post<Collection>('/admin/cms/collections', input),
  update: (id: number, input: CollectionRequest) => api.put<Collection>(`/admin/cms/collections/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/cms/collections/${id}`),
  reorder: (ids: number[]) => api.put<Collection[]>('/admin/cms/collections/reorder', { ids }),
  products: (id: number, signal?: AbortSignal) => api.get<CollectionProduct[]>(`/admin/cms/collections/${id}/products`, undefined, signal),
  setProducts: (id: number, productIds: number[]) => api.put<CollectionProduct[]>(`/admin/cms/collections/${id}/products`, { productIds }),
}

export function requestFrom(c: Collection, overrides: Partial<CollectionRequest> = {}): CollectionRequest {
  return { name: c.name, slug: c.slug, description: c.description ?? null, imageUrl: c.imageUrl ?? null, sortOrder: null, active: c.active, ...overrides }
}

export interface CollectionForm {
  name: string
  slug: string
  description: string
  imageUrl: string
  active: boolean
}

export type CollectionErrors = Partial<Record<keyof CollectionForm, string>>

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function validateCollection(f: CollectionForm): CollectionErrors {
  const e: CollectionErrors = {}
  if (!f.name.trim()) e.name = 'Name is required'
  else if (f.name.trim().length > 150) e.name = 'At most 150 characters'
  const slug = f.slug.trim()
  if (slug && !SLUG.test(slug)) e.slug = 'Use lower-case letters, digits and single hyphens'
  else if (slug.length > 170) e.slug = 'At most 170 characters'
  if (f.description.trim().length > 5000) e.description = 'At most 5000 characters'
  const m = mediaUrlError(f.imageUrl)
  if (m) e.imageUrl = m
  return e
}

export function toRequest(f: CollectionForm): CollectionRequest {
  return { name: f.name.trim(), slug: f.slug.trim() || null, description: blankToNull(f.description), imageUrl: blankToNull(f.imageUrl), sortOrder: null, active: f.active }
}

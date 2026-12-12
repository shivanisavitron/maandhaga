import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type {
  AdminProduct,
  AdminProductListItem,
  DeleteResult,
  ProductCreateInput,
  ProductListParams,
  ProductStatus,
  ProductUpdateInput,
  VariantInput,
} from '../../types/catalog'

export interface ImageUploadOptions {
  colorId?: number | null
  altText?: string
  primary?: boolean
}

export interface ImagePatch {
  altText?: string
  colorId?: number
  /** true = the image applies to every colour (sent instead of a colorId). */
  clearColor?: boolean
  primary?: boolean
  sortOrder?: number
}

const base = (id: number) => `/admin/products/${id}`

export const productsApi = {
  list: (p: ProductListParams, signal?: AbortSignal) =>
    api.get<PageResponse<AdminProductListItem>>(
      '/admin/products',
      cleanParams({ q: p.q?.trim(), status: p.status, categoryId: p.categoryId, page: p.page, size: p.size }),
      signal,
    ),
  get: (id: number, signal?: AbortSignal) => api.get<AdminProduct>(base(id), undefined, signal),
  create: (input: ProductCreateInput) => api.post<AdminProduct>('/admin/products', input),
  update: (id: number, input: ProductUpdateInput) => api.put<AdminProduct>(base(id), input),
  setStatus: (id: number, status: ProductStatus) => api.patch<AdminProduct>(`${base(id)}/status`, { status }),
  /** Hard delete, or archive when the product was ever ordered (see `archived` in the result). */
  remove: (id: number) => api.delete<DeleteResult>(base(id)),

  addVariant: (id: number, input: VariantInput) => api.post<AdminProduct>(`${base(id)}/variants`, input),
  updateVariant: (id: number, variantId: number, input: { sku?: string | null; priceOverride?: number | null; active?: boolean | null; lowStockThreshold?: number | null }) =>
    api.put<AdminProduct>(`${base(id)}/variants/${variantId}`, input),
  /** Deactivates the variant (orders keep referencing it). */
  deactivateVariant: (id: number, variantId: number) => api.delete<AdminProduct>(`${base(id)}/variants/${variantId}`),

  uploadImages: (id: number, files: File[], opts: ImageUploadOptions = {}) => {
    const form = new FormData()
    for (const f of files) form.append('files', f)
    if (opts.colorId) form.append('colorId', String(opts.colorId))
    if (opts.altText) form.append('altText', opts.altText)
    if (opts.primary) form.append('primary', 'true')
    return api.upload<AdminProduct>(`${base(id)}/images`, form)
  },
  attachImage: (id: number, mediaAssetId: number, opts: ImageUploadOptions = {}) =>
    api.post<AdminProduct>(`${base(id)}/images/attach`, { mediaAssetId, colorId: opts.colorId ?? null, altText: opts.altText ?? null, primary: Boolean(opts.primary) }),
  patchImage: (id: number, imageId: number, patch: ImagePatch) => api.patch<AdminProduct>(`${base(id)}/images/${imageId}`, patch),
  reorderImages: (id: number, imageIds: number[]) => api.put<AdminProduct>(`${base(id)}/images/order`, { imageIds }),
  removeImage: (id: number, imageId: number) => api.delete<AdminProduct>(`${base(id)}/images/${imageId}`),
}

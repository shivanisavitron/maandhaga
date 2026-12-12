import { api } from '../../api/client'
import type { MediaAsset } from '../../types/catalog'
import type { PageResponse } from '../../types/api'

export const MEDIA_MAX_BYTES = 5 * 1024 * 1024
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

/** Client-side pre-check that mirrors the server rules (JPEG/PNG/WebP/GIF, max 5 MB). Returns an error message or null. */
export function validateImageFile(file: File): string | null {
  if (!MEDIA_TYPES.includes(file.type)) return `"${file.name}" is not a JPEG, PNG, WebP or GIF image.`
  if (file.size > MEDIA_MAX_BYTES) return `"${file.name}" is larger than 5 MB.`
  if (file.size === 0) return `"${file.name}" is empty.`
  return null
}

export const mediaApi = {
  list: (page: number, size: number, signal?: AbortSignal) => api.get<PageResponse<MediaAsset>>('/admin/media', { page, size }, signal),
  upload: (file: File, altText?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (altText) form.append('altText', altText)
    return api.upload<MediaAsset>('/admin/media', form)
  },
  /** 409 MEDIA_IN_USE while a product image, category, banner, ... still uses the URL. */
  remove: (id: number) => api.delete<null>(`/admin/media/${id}`),
}

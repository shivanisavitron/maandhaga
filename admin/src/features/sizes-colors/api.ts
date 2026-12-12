import { api } from '../../api/client'
import type { ColorInput, ProductColor, ProductSize, SizeInput } from '../../types/catalog'

export const sizesApi = {
  list: (signal?: AbortSignal) => api.get<ProductSize[]>('/admin/sizes', undefined, signal),
  create: (input: SizeInput) => api.post<ProductSize>('/admin/sizes', input),
  update: (id: number, input: SizeInput) => api.put<ProductSize>(`/admin/sizes/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/sizes/${id}`),
}

export const colorsApi = {
  list: (signal?: AbortSignal) => api.get<ProductColor[]>('/admin/colors', undefined, signal),
  create: (input: ColorInput) => api.post<ProductColor>('/admin/colors', input),
  update: (id: number, input: ColorInput) => api.put<ProductColor>(`/admin/colors/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/colors/${id}`),
}

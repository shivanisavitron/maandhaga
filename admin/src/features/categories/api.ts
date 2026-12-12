import { api } from '../../api/client'
import type { Category, CategoryInput } from '../../types/catalog'

export const categoriesApi = {
  /** Flat list including inactive categories; `productCount` = products directly in the category. */
  list: (signal?: AbortSignal) => api.get<Category[]>('/admin/categories', undefined, signal),
  create: (input: CategoryInput) => api.post<Category>('/admin/categories', input),
  update: (id: number, input: CategoryInput) => api.put<Category>(`/admin/categories/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/categories/${id}`),
}

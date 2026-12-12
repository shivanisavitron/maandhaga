import type { Wishlist } from '../types/cart'
import { api } from './client'

export const wishlistApi = {
  get: (signal?: AbortSignal) => api.get<Wishlist>('/wishlist', undefined, signal),
  add: (productId: number) => api.post<Wishlist>('/wishlist/items', { productId }),
  remove: (productId: number) => api.delete<Wishlist>(`/wishlist/items/${productId}`),
}

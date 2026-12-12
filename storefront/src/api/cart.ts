import type { Cart, MergeResult } from '../types/cart'
import { api } from './client'

/** One line of POST /cart/merge (also the shape of the guest cart in localStorage). */
export interface GuestCartLine {
  variantId: number
  quantity: number
}

export const cartApi = {
  get: (signal?: AbortSignal) => api.get<Cart>('/cart', undefined, signal),
  addItem: (variantId: number, quantity: number) => api.post<Cart>('/cart/items', { variantId, quantity }),
  merge: (items: GuestCartLine[]) => api.post<MergeResult>('/cart/merge', { items }),
  /** Sets the ABSOLUTE quantity of one line (`itemId` is the cart item id, not the variant id). */
  updateItem: (itemId: number, quantity: number) => api.patch<Cart>(`/cart/items/${itemId}`, { quantity }),
  removeItem: (itemId: number) => api.delete<Cart>(`/cart/items/${itemId}`),
  applyCoupon: (code: string) => api.post<Cart>('/cart/coupon', { code }),
  removeCoupon: () => api.delete<Cart>('/cart/coupon'),
}

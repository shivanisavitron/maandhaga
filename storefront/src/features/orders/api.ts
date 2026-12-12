import { api } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { OrderDetail, OrderSummary, Tracking } from './types'

const enc = encodeURIComponent

/** Customer order endpoints (docs/api/orders.md). `page` is 0-based. */
export const ordersApi = {
  list: (page: number, size: number, signal?: AbortSignal) => api.get<PageResponse<OrderSummary>>('/orders', { page, size }, signal),
  get: (orderNumber: string, signal?: AbortSignal) => api.get<OrderDetail>(`/orders/${enc(orderNumber)}`, undefined, signal),
  tracking: (orderNumber: string, signal?: AbortSignal) => api.get<Tracking>(`/orders/${enc(orderNumber)}/tracking`, undefined, signal),
  /** The reason is optional (max 500); without one the server records "Cancelled by the customer". */
  cancel: (orderNumber: string, reason?: string) => api.post<OrderDetail>(`/orders/${enc(orderNumber)}/cancel`, reason ? { reason } : undefined),
}

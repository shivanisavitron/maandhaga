import { api } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { ReturnCreateBody, ReturnOptions, ReturnRequest } from './types'

const enc = encodeURIComponent

/** Customer return endpoints (docs/api/returns.md). `page` is 0-based. */
export const returnsApi = {
  options: (orderNumber: string, signal?: AbortSignal) => api.get<ReturnOptions>(`/orders/${enc(orderNumber)}/return-options`, undefined, signal),
  create: (orderNumber: string, body: ReturnCreateBody) => api.post<ReturnRequest>(`/orders/${enc(orderNumber)}/returns`, body),
  list: (page: number, size: number, signal?: AbortSignal) => api.get<PageResponse<ReturnRequest>>('/returns', { page, size }, signal),
  get: (id: number | string, signal?: AbortSignal) => api.get<ReturnRequest>(`/returns/${enc(String(id))}`, undefined, signal),
}

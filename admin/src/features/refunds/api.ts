import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { Refund, RefundCreateInput, RefundListParams, RefundUpdateInput } from './types'

export const refundsApi = {
  list: (p: RefundListParams, signal?: AbortSignal) =>
    api.get<PageResponse<Refund>>('/admin/refunds', cleanParams({ q: p.q?.trim(), status: p.status, returnId: p.returnId, page: p.page, size: p.size }), signal),
  get: (id: number, signal?: AbortSignal) => api.get<Refund>(`/admin/refunds/${id}`, undefined, signal),
  create: (input: RefundCreateInput) => api.post<Refund>('/admin/refunds', input),
  update: (id: number, input: RefundUpdateInput) => api.patch<Refund>(`/admin/refunds/${id}`, input),
}

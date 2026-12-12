import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { AdminReturn, ReturnActionInput, ReturnListParams } from './types'

export const returnsApi = {
  list: (p: ReturnListParams, signal?: AbortSignal) =>
    api.get<PageResponse<AdminReturn>>('/admin/returns', cleanParams({ q: p.q?.trim(), status: p.status, page: p.page, size: p.size }), signal),
  get: (id: number, signal?: AbortSignal) => api.get<AdminReturn>(`/admin/returns/${id}`, undefined, signal),
  /** One workflow step. `note` is shown to the customer and e-mailed; `restock` only counts for MARK_RECEIVED. */
  act: (id: number, input: ReturnActionInput) => api.patch<AdminReturn>(`/admin/returns/${id}`, input),
}

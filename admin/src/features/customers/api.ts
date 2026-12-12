import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { OrderStatus } from '../orders/types'
import type { CustomerDetail, CustomerListItem, CustomerListParams, CustomerOrder, CustomerStatus } from './types'

export const customersApi = {
  list: (p: CustomerListParams, signal?: AbortSignal) =>
    api.get<PageResponse<CustomerListItem>>('/admin/customers', cleanParams({ q: p.q?.trim(), status: p.status, sort: p.sort, page: p.page, size: p.size }), signal),
  get: (id: number, signal?: AbortSignal) => api.get<CustomerDetail>(`/admin/customers/${id}`, undefined, signal),
  orders: (id: number, p: { status?: OrderStatus | ''; page: number; size: number }, signal?: AbortSignal) =>
    api.get<PageResponse<CustomerOrder>>(`/admin/customers/${id}/orders`, cleanParams({ status: p.status, page: p.page, size: p.size }), signal),
  /** Blocking also revokes every refresh token of the customer. */
  setStatus: (id: number, status: CustomerStatus) => api.patch<CustomerDetail>(`/admin/customers/${id}/status`, { status }),
}

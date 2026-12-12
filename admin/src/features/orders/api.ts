import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { AdminOrder, AdminOrderRow, OrderListParams, OrderStatus, ShipmentInput } from './types'

const base = (id: number) => `/admin/orders/${id}`

export const ordersApi = {
  list: (p: OrderListParams, signal?: AbortSignal) =>
    api.get<PageResponse<AdminOrderRow>>('/admin/orders', cleanParams({ q: p.q?.trim(), status: p.status, from: p.from, to: p.to, page: p.page, size: p.size }), signal),
  get: (id: number, signal?: AbortSignal) => api.get<AdminOrder>(base(id), undefined, signal),
  /** Goes through the status machine. `note` is shown to the customer. */
  setStatus: (id: number, status: OrderStatus, note?: string) => api.patch<AdminOrder>(`${base(id)}/status`, { status, ...(note?.trim() ? { note: note.trim() } : {}) }),
  confirmCod: (id: number, note?: string) => api.post<AdminOrder>(`${base(id)}/confirm-cod`, note?.trim() ? { note: note.trim() } : {}),
  addShipment: (id: number, input: ShipmentInput) => api.post<AdminOrder>(`${base(id)}/shipment`, input),
  cancel: (id: number, reason: string) => api.post<AdminOrder>(`${base(id)}/cancel`, { reason }),
}

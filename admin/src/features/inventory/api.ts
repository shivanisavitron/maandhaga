import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { InventoryMovement, InventoryRow } from '../../types/catalog'

export interface InventoryListParams {
  q?: string
  lowStock?: boolean
  page: number
  size: number
}

export const inventoryApi = {
  list: (p: InventoryListParams, signal?: AbortSignal) =>
    api.get<PageResponse<InventoryRow>>('/admin/inventory', cleanParams({ q: p.q?.trim(), lowStock: p.lowStock ? true : undefined, page: p.page, size: p.size }), signal),
  adjust: (variantId: number, delta: number, reason: string) => api.patch<InventoryRow>(`/admin/inventory/${variantId}`, { delta, reason }),
  movements: (variantId: number, page: number, size: number, signal?: AbortSignal) =>
    api.get<PageResponse<InventoryMovement>>(`/admin/inventory/${variantId}/movements`, { page, size }, signal),
}

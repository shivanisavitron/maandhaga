import { api } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { InventoryRow } from '../../types/catalog'
import type { DashboardSummary, RecentOrder, SalesRange, SalesSeries } from './types'

export const dashboardApi = {
  summary: (signal?: AbortSignal) => api.get<DashboardSummary>('/admin/dashboard/summary', undefined, signal),
  sales: (range: SalesRange, signal?: AbortSignal) => api.get<SalesSeries>('/admin/dashboard/sales', { range }, signal),
  /** A plain array, newest first (not a page). */
  recentOrders: (limit: number, signal?: AbortSignal) => api.get<RecentOrder[]>('/admin/dashboard/recent-orders', { limit }, signal),
  /** Active variants at or below their alert level, lowest stock first (docs/api/catalog.md). */
  lowStock: (size: number, signal?: AbortSignal) => api.get<PageResponse<InventoryRow>>('/admin/inventory/low-stock', { page: 0, size }, signal),
}

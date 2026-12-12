/** Contract types of docs/api/adminops.md (Dashboard). Money is INR with 2 decimals. */
import type { OrderStatus, PaymentMethod, PaymentStatus } from '../orders/types'

export interface DashboardSummary {
  totalRevenue: number
  todayRevenue: number
  monthRevenue: number
  totalOrders: number
  todayOrders: number
  monthOrders: number
  pendingOrders: number
  completedOrders: number
  totalCustomers: number
  newCustomersThisMonth: number
  lowStockProducts: number
  lowStockVariants: number
  lowStockThreshold: number
  pendingReviews: number
  newsletterSubscribers: number
  ordersByStatus: Partial<Record<OrderStatus, number>>
  timeZone: string
  asOf: string
}

export type SalesRange = '7d' | '30d' | '12m'

export interface SalesPoint {
  /** `yyyy-MM-dd` (DAY) or `yyyy-MM` (MONTH) on the Indian calendar. */
  period: string
  revenue: number
  orders: number
}

export interface TopProduct {
  productId: number
  name: string
  slug?: string
  imageUrl?: string
  unitsSold: number
  revenue: number
}

export interface SalesSeries {
  range: SalesRange
  granularity: 'DAY' | 'MONTH'
  from: string
  to: string
  timeZone: string
  points: SalesPoint[]
  totalRevenue: number
  totalOrders: number
  topProducts: TopProduct[]
}

export interface RecentOrder {
  id: number
  orderNumber: string
  customerName?: string
  customerEmail?: string
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  totalAmount: number
  placedAt: string
}

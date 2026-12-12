/** Contract types of docs/api/returns.md, "Admin returns" (fields whose value is null are omitted by the API). */
import type { OrderStatus, PaymentMethod, PaymentStatus } from '../orders/types'
import type { RefundSummary } from '../refunds/types'

export type ReturnStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'PICKED_UP' | 'RECEIVED' | 'CLOSED'

export type ReturnType = 'RETURN' | 'EXCHANGE'

export type ReturnAction = 'APPROVE' | 'REJECT' | 'MARK_PICKED_UP' | 'MARK_RECEIVED' | 'CLOSE'

export interface AdminReturn {
  id: number
  orderId: number
  orderNumber: string
  orderStatus: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  orderTotal: number
  deliveredAt?: string
  customerId?: number
  customerName?: string
  customerEmail?: string
  customerPhone?: string
  orderItemId: number
  productName: string
  sku?: string
  size?: string
  color?: string
  imageUrl?: string
  unitPrice: number
  orderedQuantity: number
  /** Units this request covers (one order line per request). */
  quantity: number
  type: ReturnType
  reason: string
  reasonLabel: string
  comments?: string
  status: ReturnStatus
  adminNote?: string
  /** What the status allows now; the buttons are built from it. */
  allowedActions: ReturnAction[]
  /** Units put back on the shelf; present once the goods are received. */
  restockedQuantity?: number
  refunds: RefundSummary[]
  createdAt: string
  updatedAt: string
}

export interface ReturnListParams {
  q?: string
  status?: ReturnStatus | ''
  page: number
  size: number
}

export interface ReturnActionInput {
  action: ReturnAction
  note?: string
  restock?: boolean
}

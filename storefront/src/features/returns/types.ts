/** Return and exchange DTOs (docs/api/returns.md). Fields whose value is null are omitted by the server. */

export type ReturnType = 'RETURN' | 'EXCHANGE'
export type ReturnStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'PICKED_UP' | 'RECEIVED' | 'CLOSED'

export interface ReturnReason {
  code: string
  label: string
}

export interface ReturnOptionItem {
  orderItemId: number
  productName: string
  size?: string
  color?: string
  imageUrl?: string
  unitPrice: number
  orderedQuantity: number
  returnableQuantity: number
  hasOpenRequest: boolean
}

/** `GET /orders/{orderNumber}/return-options`: everything the request form needs. */
export interface ReturnOptions {
  orderNumber: string
  orderStatus: string
  eligible: boolean
  reasonCode?: string
  reasonMessage?: string
  windowDays: number
  returnableUntil?: string
  items: ReturnOptionItem[]
  reasons: ReturnReason[]
}

export interface ReturnRefund {
  id: number
  amount: number
  status: string
  processedAt?: string
}

export interface ReturnRequest {
  id: number
  orderId: number
  orderNumber: string
  orderItemId: number
  productName: string
  sku: string
  size?: string
  color?: string
  imageUrl?: string
  unitPrice: number
  quantity: number
  type: ReturnType
  reason: string
  reasonLabel: string
  comments?: string
  status: string
  adminNote?: string
  refunds: ReturnRefund[]
  createdAt: string
  updatedAt: string
}

/** Body of `POST /orders/{orderNumber}/returns`. */
export interface ReturnCreateBody {
  orderItemId: number
  quantity: number
  type: ReturnType
  reason: string
  comments?: string
}

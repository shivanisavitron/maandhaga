/** Contract types of docs/api/returns.md, "Admin refunds" (fields whose value is null are omitted by the API). */

export type RefundStatus = 'REQUESTED' | 'APPROVED' | 'PROCESSING' | 'REFUNDED' | 'FAILED'

export type PaymentProvider = 'COD' | 'RAZORPAY'

/** `refunds[]` of a return. */
export interface RefundSummary {
  id: number
  amount: number
  status: RefundStatus
  processedAt?: string
}

export interface Refund {
  id: number
  orderId: number
  orderNumber: string
  customerName?: string
  customerEmail?: string
  paymentId: number
  paymentProvider: PaymentProvider
  paymentStatus: string
  paymentAmount: number
  /** What can still be refunded on the payment (FAILED refunds do not count). */
  refundableRemaining: number
  returnId?: number
  amount: number
  status: RefundStatus
  /** True for a cash-on-delivery payment: the payout is made by hand, outside the system. */
  offline: boolean
  providerRefundId?: string
  reason?: string
  processedAt?: string
  actorUserId?: number
  actorName?: string
  /** The statuses the refund may move to now; the buttons are built from it. */
  allowedStatuses: RefundStatus[]
  createdAt: string
  updatedAt: string
}

export interface RefundListParams {
  q?: string
  status?: RefundStatus | ''
  returnId?: number
  page: number
  size: number
}

/** POST body: send exactly one of `returnId` / `orderId`. */
export interface RefundCreateInput {
  returnId?: number
  orderId?: number
  amount?: number
  reason?: string
}

export interface RefundUpdateInput {
  status: RefundStatus
  note?: string
  providerRefundId?: string
}

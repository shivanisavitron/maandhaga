/** Labels and tones for order and payment statuses (docs/api/orders.md). Unknown values are humanised, never hidden. */

export type Tone = 'neutral' | 'progress' | 'success' | 'danger'

const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'neutral' },
  PLACED: { label: 'Order placed', tone: 'neutral' },
  CONFIRMED: { label: 'Confirmed', tone: 'progress' },
  PROCESSING: { label: 'Being prepared', tone: 'progress' },
  SHIPPED: { label: 'Shipped', tone: 'progress' },
  OUT_FOR_DELIVERY: { label: 'Out for delivery', tone: 'progress' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  RETURN_REQUESTED: { label: 'Return requested', tone: 'neutral' },
  RETURNED: { label: 'Returned', tone: 'neutral' },
  REFUNDED: { label: 'Refunded', tone: 'success' },
  PAYMENT_FAILED: { label: 'Payment failed', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'danger' },
}

const PAYMENT_STATUS: Record<string, string> = {
  CREATED: 'Awaiting payment',
  COD_PENDING: 'Pay on delivery',
  COD_COLLECTED: 'Paid (cash on delivery)',
  CAPTURED: 'Paid online',
  FAILED: 'Payment failed',
  REFUND_PENDING: 'Refund in progress',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partially refunded',
}

/** `OUT_FOR_DELIVERY` -> `Out for delivery`. */
export function humanize(code: string): string {
  const text = code.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function orderStatusLabel(status: string): string {
  return ORDER_STATUS[status]?.label ?? humanize(status)
}

export function orderStatusTone(status: string): Tone {
  return ORDER_STATUS[status]?.tone ?? 'neutral'
}

/**
 * Payment line of an order. A cancelled (or never paid) cash-on-delivery order keeps `COD_PENDING` although nothing was
 * ever collected, so the order status wins there (docs/api/orders.md).
 */
export function paymentLabel(paymentStatus: string, orderStatus: string): string {
  if (orderStatus === 'CANCELLED' && paymentStatus === 'COD_PENDING') return 'No payment taken'
  return PAYMENT_STATUS[paymentStatus] ?? humanize(paymentStatus)
}

export function paymentMethodLabel(method: string): string {
  return method === 'COD' ? 'Cash on delivery' : method === 'ONLINE' ? 'Online payment' : humanize(method)
}

/** Delivered orders (and ones with a return in progress, where more lines can still be added) can start a return or exchange. */
export function canRequestReturn(status: string): boolean {
  return status === 'DELIVERED' || status === 'RETURN_REQUESTED'
}

/** The server accepts reviews only from customers with a DELIVERED order of the product. */
export function canReview(status: string): boolean {
  return status === 'DELIVERED'
}

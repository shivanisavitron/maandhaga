import type { AdminOrderRow } from '../orders/types'
import type { AdminReturn } from '../returns/types'

/** What a new refund is opened for: a received return, or a cancelled order that was paid online. */
export type RefundTarget = { kind: 'return'; ret: AdminReturn } | { kind: 'order'; order: AdminOrderRow }

export function targetKey(t: RefundTarget): string {
  return t.kind === 'return' ? `return-${t.ret.id}` : `order-${t.order.id}`
}

export function targetOrderId(t: RefundTarget): number {
  return t.kind === 'return' ? t.ret.orderId : t.order.id
}

export function targetOrderNumber(t: RefundTarget): string {
  return t.kind === 'return' ? t.ret.orderNumber : t.order.orderNumber
}

/** The most that can possibly be refunded: what the customer paid. The server's own balance is fetched separately. */
export function targetUpperBound(t: RefundTarget): number {
  return t.kind === 'return' ? t.ret.orderTotal : t.order.total
}

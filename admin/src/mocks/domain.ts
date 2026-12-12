/**
 * Write side of the mock API: the order status machine, cancellation, shipments, returns, refunds and stock changes.
 * One implementation shared by the HTTP handlers and the seed, so seeded data goes through the same rules as the UI.
 * Business error codes and messages follow docs/api/orders.md and docs/api/returns.md.
 */
import type { MovementType } from '../types/catalog'
import type { OrderStatus, PaymentStatus, ShipmentInput } from '../features/orders/types'
import type { ReturnAction } from '../features/returns/types'
import type { RefundStatus } from '../features/refunds/types'
import type { Db, OrderRecord, RefundRecord, ReturnRecord } from './db'
import { nextId } from './ids'
import { badRequest, business, conflict, invalid, notFound } from './errors'
import { allowedRefundStatuses, allowedReturnActions, findVariant, money, orderOf, refundableRemaining, TRANSITIONS } from './views'

export const iso = (at?: number): string => new Date(at ?? Date.now()).toISOString()

// ---- stock -----------------------------------------------------------------------------------------------------------

interface StockOptions {
  reference?: string
  note?: string
  actorId?: number
  at?: number
}

/** Changes `onHand` of a variant and appends the ledger row (docs/PLAN.md section 6). Never lets stock go below reserved. */
export function changeStock(db: Db, variantId: number, delta: number, type: MovementType, opts: StockOptions = {}): void {
  const found = findVariant(db, variantId)
  if (!found) throw notFound('VARIANT_NOT_FOUND', 'Variant not found.')
  const { product, variant } = found
  const next = variant.onHand + delta
  if (next < variant.reserved || next < 0) throw business('INSUFFICIENT_STOCK', 'Not enough stock: the result would go below the reserved quantity.')
  variant.onHand = next
  variant.available = next - variant.reserved
  product.updatedAt = iso(opts.at)
  db.movements.push({
    id: nextId(db, 'movement'),
    variantId,
    type,
    quantity: type === 'ADJUST' ? delta : Math.abs(delta),
    reference: opts.reference,
    note: opts.note,
    actorUserId: opts.actorId,
    createdAt: iso(opts.at),
  })
}

// ---- orders ----------------------------------------------------------------------------------------------------------

function actorName(db: Db, actorId?: number): string | undefined {
  return actorId ? db.users.find((u) => u.id === actorId)?.name : undefined
}

export function recordHistory(db: Db, rec: OrderRecord, from: OrderStatus | undefined, to: OrderStatus, note: string | undefined, actorId: number | undefined, at?: number): void {
  rec.history.push({ id: nextId(db, 'history'), fromStatus: from, toStatus: to, note, actorUserId: actorId, actorName: actorName(db, actorId), at: iso(at) })
}

interface MoveOptions {
  actorId?: number
  note?: string
  at?: number
}

/** Moves an order through the status machine; every move writes a history row. Illegal moves are 422 INVALID_STATUS_TRANSITION. */
export function transitionOrder(db: Db, rec: OrderRecord, to: OrderStatus, opts: MoveOptions = {}): void {
  const from = rec.order.status
  if (!(TRANSITIONS[from] ?? []).includes(to)) {
    throw business('INVALID_STATUS_TRANSITION', `An order cannot move from ${from} to ${to}.`)
  }
  const stamp = iso(opts.at)
  const o = rec.order
  o.status = to
  if (to === 'CONFIRMED') o.confirmedAt = stamp
  if (to === 'SHIPPED') o.shippedAt = stamp
  if (to === 'OUT_FOR_DELIVERY' && rec.shipments[0]) rec.shipments[0].status = 'OUT_FOR_DELIVERY'
  if (to === 'DELIVERED' && from !== 'RETURN_REQUESTED') {
    o.deliveredAt = stamp
    if (rec.shipments[0]) {
      rec.shipments[0].status = 'DELIVERED'
      rec.shipments[0].deliveredAt = stamp
    }
    if (o.paymentMethod === 'COD') {
      o.paymentStatus = 'COD_COLLECTED'
      rec.payment.status = 'COD_COLLECTED'
      rec.payment.capturedAt = stamp
    }
  }
  recordHistory(db, rec, from, to, opts.note, opts.actorId, opts.at)
}

/** Full cancellation: stock back on the shelf, coupon use given back, history row. (Before SHIPPED only.) */
export function cancelOrder(db: Db, rec: OrderRecord, reason: string, opts: MoveOptions = {}): void {
  transitionOrder(db, rec, 'CANCELLED', { ...opts, note: reason })
  const stamp = iso(opts.at)
  rec.order.cancelledAt = stamp
  rec.order.cancelReason = reason
  for (const item of rec.order.items) {
    if (item.variantId !== undefined) {
      changeStock(db, item.variantId, item.quantity, 'RESTOCK', { reference: rec.order.orderNumber, note: 'Order cancelled', actorId: opts.actorId, at: opts.at })
    }
  }
  if (rec.order.couponCode) {
    const coupon = db.coupons.find((c) => c.code === rec.order.couponCode)
    if (coupon && coupon.usedCount > 0) coupon.usedCount -= 1
  }
}

export function confirmCod(db: Db, rec: OrderRecord, opts: MoveOptions = {}): void {
  if (rec.order.paymentMethod !== 'COD') throw business('NOT_A_COD_ORDER', 'Only cash on delivery orders can be confirmed this way.')
  transitionOrder(db, rec, 'CONFIRMED', { ...opts, note: opts.note || 'Cash on delivery order confirmed' })
}

export function addShipment(db: Db, rec: OrderRecord, input: ShipmentInput, opts: MoveOptions = {}): void {
  if (rec.order.status !== 'PROCESSING') {
    throw business('INVALID_STATUS_TRANSITION', `A shipment can only be added while the order is processing (it is ${rec.order.status}).`)
  }
  const stamp = iso(opts.at)
  rec.shipments.unshift({
    id: nextId(db, 'shipment'),
    courier: input.courier,
    trackingNumber: input.trackingNumber,
    trackingUrl: input.trackingUrl,
    status: 'SHIPPED',
    shippedAt: stamp,
  })
  const tracking = input.trackingNumber ? ` (tracking ${input.trackingNumber})` : ''
  transitionOrder(db, rec, 'SHIPPED', { ...opts, note: `Shipped via ${input.courier}${tracking}` })
}

// ---- returns ---------------------------------------------------------------------------------------------------------

const OPEN_RETURN: string[] = ['REQUESTED', 'APPROVED', 'PICKED_UP']

export function createReturn(
  db: Db,
  input: { orderId: number; orderItemId: number; quantity: number; type: 'RETURN' | 'EXCHANGE'; reason: string; comments?: string; at?: number },
): ReturnRecord {
  const rec = orderOf(db, input.orderId)
  if (!rec) throw notFound('ORDER_NOT_FOUND', 'Order not found.')
  const stamp = iso(input.at)
  const ret: ReturnRecord = {
    id: nextId(db, 'return'),
    orderId: input.orderId,
    orderItemId: input.orderItemId,
    quantity: input.quantity,
    type: input.type,
    reason: input.reason,
    comments: input.comments,
    status: 'REQUESTED',
    createdAt: stamp,
    updatedAt: stamp,
  }
  db.returns.push(ret)
  if (rec.order.status === 'DELIVERED') {
    transitionOrder(db, rec, 'RETURN_REQUESTED', { actorId: rec.customerId, note: input.type === 'EXCHANGE' ? 'Exchange requested' : 'Return requested', at: input.at })
  }
  return ret
}

/** One workflow step of a return (docs/api/returns.md, PATCH /admin/returns/{id}). */
export function actOnReturn(db: Db, ret: ReturnRecord, action: ReturnAction, opts: MoveOptions & { restock?: boolean } = {}): void {
  if (!allowedReturnActions(ret.status).includes(action)) {
    throw business('INVALID_RETURN_TRANSITION', `The action ${action} is not allowed while the request is ${ret.status}.`)
  }
  const note = opts.note?.trim()
  if (action === 'REJECT' && !note) throw badRequest('REASON_REQUIRED', 'A note is required to reject a return request.')
  const rec = orderOf(db, ret.orderId)!
  const next = { APPROVE: 'APPROVED', REJECT: 'REJECTED', MARK_PICKED_UP: 'PICKED_UP', MARK_RECEIVED: 'RECEIVED', CLOSE: 'CLOSED' } as const
  ret.status = next[action]
  if (note) ret.adminNote = note
  ret.updatedAt = iso(opts.at)
  if (action === 'MARK_RECEIVED') {
    const item = rec.order.items.find((i) => i.id === ret.orderItemId)
    if (opts.restock && item?.variantId !== undefined) {
      changeStock(db, item.variantId, ret.quantity, 'RESTOCK', { reference: `RETURN-${ret.id}`, note: 'Returned goods restocked', actorId: opts.actorId, at: opts.at })
      ret.restockedQuantity = ret.quantity
    } else {
      ret.restockedQuantity = 0
    }
  }
  // The order leaves RETURN_REQUESTED once no request of it is open any more.
  if (rec.order.status === 'RETURN_REQUESTED') {
    const mine = db.returns.filter((r) => r.orderId === rec.id)
    if (!mine.some((r) => OPEN_RETURN.includes(r.status))) {
      const cameBack = mine.some((r) => r.type === 'RETURN' && (r.status === 'RECEIVED' || r.status === 'CLOSED'))
      if (cameBack) transitionOrder(db, rec, 'RETURNED', { actorId: opts.actorId, note: 'Return received', at: opts.at })
      else transitionOrder(db, rec, 'DELIVERED', { actorId: opts.actorId, note: 'Return request closed without a return', at: opts.at })
    }
  }
}

// ---- refunds ---------------------------------------------------------------------------------------------------------

/** Derives the payment status from the refund rows (docs/api/returns.md, "Payment status"). */
export function syncPaymentStatus(db: Db, rec: OrderRecord): void {
  const live = db.refunds.filter((f) => f.orderId === rec.id && f.status !== 'FAILED')
  const refunded = live.filter((f) => f.status === 'REFUNDED').reduce((s, f) => s + f.amount, 0)
  const open = live.some((f) => f.status !== 'REFUNDED')
  let status: PaymentStatus
  if (refunded >= rec.payment.amount && refunded > 0) status = 'REFUNDED'
  else if (open) status = 'REFUND_PENDING'
  else if (refunded > 0) status = 'PARTIALLY_REFUNDED'
  else status = rec.payment.provider === 'COD' ? 'COD_COLLECTED' : 'CAPTURED'
  rec.order.paymentStatus = status
  rec.payment.status = status
}

const MONEY_2DP = /^\d+(\.\d{1,2})?$/

export function createRefund(db: Db, input: { returnId?: number; orderId?: number; amount?: number; reason?: string; actorId?: number; at?: number }): RefundRecord {
  const hasReturn = input.returnId !== undefined && input.returnId !== null
  const hasOrder = input.orderId !== undefined && input.orderId !== null
  if (!hasReturn && !hasOrder) throw badRequest('REFUND_TARGET_REQUIRED', 'Send either a returnId or an orderId.')
  if (input.amount !== undefined && input.amount !== null) {
    if (!(input.amount > 0) || !MONEY_2DP.test(String(input.amount))) throw invalid({ field: 'amount', message: 'Amount must be greater than 0 with at most 2 decimals' })
  }
  if (input.reason && input.reason.length > 500) throw invalid({ field: 'reason', message: 'At most 500 characters' })

  let rec: OrderRecord | undefined
  let ret: ReturnRecord | undefined
  if (hasReturn) {
    ret = db.returns.find((r) => r.id === input.returnId)
    if (!ret) throw notFound('RETURN_NOT_FOUND', 'Return request not found.')
    if (hasOrder && input.orderId !== ret.orderId) throw badRequest('ORDER_MISMATCH', 'The return does not belong to that order.')
    rec = orderOf(db, ret.orderId)
  } else {
    rec = orderOf(db, input.orderId as number)
    if (!rec) throw notFound('ORDER_NOT_FOUND', 'Order not found.')
  }
  if (!rec) throw notFound('ORDER_NOT_FOUND', 'Order not found.')

  if (ret) {
    if (ret.type === 'EXCHANGE') throw business('REFUND_NOT_APPLICABLE', 'An exchange does not create a refund.')
    if (ret.status !== 'RECEIVED' && ret.status !== 'CLOSED') throw business('RETURN_NOT_RECEIVED', 'The goods of this return have not been received yet.')
    if (db.refunds.some((f) => f.returnId === ret.id && f.status !== 'FAILED')) throw conflict('REFUND_ALREADY_EXISTS', 'This return already has a refund.')
  } else if (rec.order.status !== 'CANCELLED' || rec.payment.provider === 'COD') {
    throw business('REFUND_NOT_APPLICABLE', 'Only a cancelled order that was paid online can be refunded without a return (a cancelled cash-on-delivery order was never collected).')
  }

  const collected = rec.order.deliveredAt !== undefined || ['CAPTURED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(rec.order.paymentStatus)
  if (!collected || rec.order.paymentStatus === 'REFUNDED') throw business('PAYMENT_NOT_REFUNDABLE', 'The payment was not collected yet, or it is already fully refunded.')
  const remaining = refundableRemaining(db, rec)
  if (remaining <= 0) throw business('REFUND_EXCEEDS_PAYMENT', 'Nothing is left to refund on this payment.')

  let amount = input.amount
  if (amount === undefined || amount === null) {
    if (ret) {
      const item = rec.order.items.find((i) => i.id === ret.orderItemId)!
      const lineValue = item.unitPrice * ret.quantity
      const share = rec.order.subtotal > 0 ? (rec.order.discount * lineValue) / rec.order.subtotal : 0
      amount = Math.min(money(lineValue - share), remaining)
    } else {
      amount = remaining
    }
  }
  if (amount > remaining) throw business('REFUND_EXCEEDS_PAYMENT', `The amount is more than what is still refundable (${remaining.toFixed(2)}).`)

  const stamp = iso(input.at)
  const refund: RefundRecord = {
    id: nextId(db, 'refund'),
    orderId: rec.id,
    returnId: ret?.id,
    amount: money(amount),
    status: 'REQUESTED',
    reason: input.reason?.trim() || (ret ? `Return #${ret.id}` : 'Order cancelled'),
    actorUserId: input.actorId,
    createdAt: stamp,
    updatedAt: stamp,
  }
  db.refunds.push(refund)
  syncPaymentStatus(db, rec)
  return refund
}

export function updateRefund(
  db: Db,
  refund: RefundRecord,
  input: { status: RefundStatus; note?: string; providerRefundId?: string },
  opts: { actorId?: number; at?: number } = {},
): void {
  const rec = orderOf(db, refund.orderId)!
  if (!allowedRefundStatuses(refund.status).includes(input.status)) {
    throw business('INVALID_REFUND_TRANSITION', `A refund cannot move from ${refund.status} to ${input.status}.`)
  }
  const note = input.note?.trim()
  if (input.status === 'FAILED' && !note) throw badRequest('REASON_REQUIRED', 'A note is required to mark a refund as failed.')
  const providerId = input.providerRefundId?.trim()
  if (providerId) {
    if (rec.payment.provider === 'COD') throw badRequest('PROVIDER_REFUND_ID_NOT_ALLOWED', 'A cash-on-delivery refund is paid out by hand: there is no provider refund id.')
    if (db.refunds.some((f) => f.id !== refund.id && f.providerRefundId === providerId)) throw conflict('PROVIDER_REFUND_ID_TAKEN', 'That provider refund id is already recorded.')
  }
  refund.status = input.status
  if (note) refund.reason = `${refund.reason ? `${refund.reason} | ` : ''}${note}`.slice(0, 500)
  if (providerId && input.status === 'REFUNDED') refund.providerRefundId = providerId
  if (input.status === 'REFUNDED' || input.status === 'FAILED') refund.processedAt = iso(opts.at)
  refund.actorUserId = opts.actorId
  refund.updatedAt = iso(opts.at)
  syncPaymentStatus(db, rec)
  if (input.status === 'REFUNDED' && rec.order.status === 'RETURNED') {
    const received = db.returns.filter((r) => r.orderId === rec.id && r.type === 'RETURN' && (r.status === 'RECEIVED' || r.status === 'CLOSED'))
    const allRefunded = received.every((r) => db.refunds.some((f) => f.returnId === r.id && f.status === 'REFUNDED'))
    if (allRefunded) transitionOrder(db, rec, 'REFUNDED', { actorId: opts.actorId, note: 'Refund processed', at: opts.at })
  }
}

/** Admin orders, returns and refunds (docs/api/orders.md, docs/api/returns.md). Rules live in domain.ts. */
import type { OrderStatus } from '../../features/orders/types'
import type { ReturnAction } from '../../features/returns/types'
import type { RefundStatus } from '../../features/refunds/types'
import type { Db } from '../db'
import { actOnReturn, addShipment, cancelOrder, confirmCod, createRefund, transitionOrder, updateRefund } from '../domain'
import { badRequest, business, invalid, notFound } from '../errors'
import { created, pageOf, route, type Ctx } from '../mockHttp'
import { Checks, isNum } from '../util'
import { adminOrderView, istDay, orderOf, orderRow, refundView, returnView } from '../views'

const ORDER_STATUSES: OrderStatus[] = [
  'PENDING_PAYMENT',
  'PLACED',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED',
  'REFUNDED',
  'PAYMENT_FAILED',
  'EXPIRED',
]
const RETURN_STATUSES = ['REQUESTED', 'APPROVED', 'REJECTED', 'PICKED_UP', 'RECEIVED', 'CLOSED']
const REFUND_STATUSES = ['REQUESTED', 'APPROVED', 'PROCESSING', 'REFUNDED', 'FAILED']
const NOT_SETTABLE: OrderStatus[] = ['PLACED', 'PENDING_PAYMENT', 'PAYMENT_FAILED', 'EXPIRED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED']

function enumParam<T extends string>(ctx: Ctx, name: string, allowed: readonly T[]): T | '' {
  const v = ctx.str(name)
  if (v && !allowed.includes(v as T)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter '${name}'.`)
  return v as T | ''
}

function findOrder(ctx: Ctx) {
  const rec = orderOf(ctx.db, ctx.id())
  if (!rec) throw notFound('ORDER_NOT_FOUND', 'Order not found.')
  return rec
}

const contains = (haystack: (string | undefined)[], q: string) => haystack.some((h) => (h ?? '').toLowerCase().includes(q))

function noteOf(body: Record<string, unknown>, max = 500): string | undefined {
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (note.length > max) throw invalid({ field: 'note', message: `size must be at most ${max}` })
  return note || undefined
}

export const orderHandlers = [
  route('get', '/admin/orders', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const status = enumParam(ctx, 'status', ORDER_STATUSES)
    const from = ctx.str('from')
    const to = ctx.str('to')
    for (const d of [from, to]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw badRequest('INVALID_PARAMETER', 'Dates must look like yyyy-MM-dd.')
    if (from && to && to < from) throw badRequest('INVALID_DATE_RANGE', 'The end date must not be before the start date.')
    const { page, size } = ctx.paging()
    const rows = ctx.db.orders
      .filter((r) => !status || r.order.status === status)
      .filter((r) => !from || istDay(r.order.placedAt) >= from)
      .filter((r) => !to || istDay(r.order.placedAt) <= to)
      .filter((r) => !q || contains([r.order.orderNumber, r.order.customerEmail, r.order.shippingAddress.fullName, r.order.shippingAddress.phone, r.order.customerPhone], q))
      .sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt) || b.id - a.id)
      .map((r) => orderRow(ctx.db, r))
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/orders/:id', 'admin', (ctx) => adminOrderView(ctx.db, findOrder(ctx))),

  route('patch', '/admin/orders/:id/status', 'admin', async (ctx) => {
    const rec = findOrder(ctx)
    const body = await ctx.body<{ status?: OrderStatus; note?: string }>()
    if (!body.status || !ORDER_STATUSES.includes(body.status)) throw invalid({ field: 'status', message: 'must be a valid order status' })
    const note = noteOf(body)
    if (body.status === 'SHIPPED') throw business('SHIPMENT_REQUIRED', 'Add a shipment to ship the order: it moves to shipped by itself.')
    if (NOT_SETTABLE.includes(body.status)) throw business('STATUS_NOT_SETTABLE', `The status ${body.status} is set by checkout or the returns flow, not by hand.`)
    if (body.status === 'CANCELLED') {
      if (!note) throw badRequest('REASON_REQUIRED', 'A note is required to cancel an order.')
      cancelOrder(ctx.db, rec, note, { actorId: ctx.user.id })
    } else {
      transitionOrder(ctx.db, rec, body.status, { actorId: ctx.user.id, note })
    }
    return adminOrderView(ctx.db, rec)
  }),

  route('post', '/admin/orders/:id/confirm-cod', 'admin', async (ctx) => {
    const rec = findOrder(ctx)
    const body = await ctx.body()
    confirmCod(ctx.db, rec, { actorId: ctx.user.id, note: noteOf(body) })
    return adminOrderView(ctx.db, rec)
  }),

  route('post', '/admin/orders/:id/shipment', 'admin', async (ctx) => {
    const rec = findOrder(ctx)
    const body = await ctx.body<{ courier?: string; trackingNumber?: string; trackingUrl?: string }>()
    const c = new Checks()
    const courier = c.text(body, 'courier', { required: true, max: 100 })
    const trackingNumber = c.text(body, 'trackingNumber', { max: 100 })
    const trackingUrl = c.text(body, 'trackingUrl', { max: 500 })
    if (trackingUrl && !/^https?:\/\/\S+$/i.test(trackingUrl)) c.add('trackingUrl', 'must be a http or https link')
    c.throwIfAny()
    addShipment(ctx.db, rec, { courier, trackingNumber: trackingNumber || undefined, trackingUrl: trackingUrl || undefined }, { actorId: ctx.user.id })
    return adminOrderView(ctx.db, rec)
  }),

  route('post', '/admin/orders/:id/cancel', 'admin', async (ctx) => {
    const rec = findOrder(ctx)
    const body = await ctx.body<{ reason?: string }>()
    const c = new Checks()
    const reason = c.text(body, 'reason', { required: true, max: 500 })
    c.throwIfAny()
    cancelOrder(ctx.db, rec, reason, { actorId: ctx.user.id })
    return adminOrderView(ctx.db, rec)
  }),
]

// ---- returns ---------------------------------------------------------------------------------------------------------

function findReturn(ctx: Ctx) {
  const ret = ctx.db.returns.find((r) => r.id === ctx.id())
  if (!ret) throw notFound('RETURN_NOT_FOUND', 'Return request not found.')
  return ret
}

export const returnHandlers = [
  route('get', '/admin/returns', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const status = enumParam(ctx, 'status', RETURN_STATUSES)
    const { page, size } = ctx.paging()
    const rows = ctx.db.returns
      .filter((r) => !status || r.status === status)
      .map((r) => returnView(ctx.db, r))
      .filter((r) => !q || contains([r.orderNumber, r.customerEmail, r.customerName, r.customerPhone, r.productName], q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/returns/:id', 'admin', (ctx) => returnView(ctx.db, findReturn(ctx))),

  route('patch', '/admin/returns/:id', 'admin', async (ctx) => {
    const ret = findReturn(ctx)
    const body = await ctx.body<{ action?: ReturnAction; note?: string; restock?: boolean }>()
    if (!body.action || !['APPROVE', 'REJECT', 'MARK_PICKED_UP', 'MARK_RECEIVED', 'CLOSE'].includes(body.action)) {
      throw invalid({ field: 'action', message: 'must be one of APPROVE, REJECT, MARK_PICKED_UP, MARK_RECEIVED, CLOSE' })
    }
    actOnReturn(ctx.db, ret, body.action, { actorId: ctx.user.id, note: noteOf(body, 1000), restock: body.restock === true })
    return returnView(ctx.db, ret)
  }),
]

// ---- refunds ---------------------------------------------------------------------------------------------------------

function findRefund(ctx: Ctx, db: Db) {
  const refund = db.refunds.find((f) => f.id === ctx.id())
  if (!refund) throw notFound('REFUND_NOT_FOUND', 'Refund not found.')
  return refund
}

export const refundHandlers = [
  route('get', '/admin/refunds', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const status = enumParam(ctx, 'status', REFUND_STATUSES)
    const returnId = ctx.str('returnId') ? ctx.int('returnId', 0) : 0
    const { page, size } = ctx.paging()
    const rows = ctx.db.refunds
      .filter((f) => !status || f.status === status)
      .filter((f) => !returnId || f.returnId === returnId)
      .map((f) => refundView(ctx.db, f))
      .filter((f) => !q || contains([f.orderNumber, f.customerEmail, f.customerName], q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/refunds/:id', 'admin', (ctx) => refundView(ctx.db, findRefund(ctx, ctx.db))),

  route('post', '/admin/refunds', 'admin', async (ctx) => {
    const body = await ctx.body<{ returnId?: number; orderId?: number; amount?: number; reason?: string }>()
    const refund = createRefund(ctx.db, {
      returnId: isNum(body.returnId) ? body.returnId : undefined,
      orderId: isNum(body.orderId) ? body.orderId : undefined,
      amount: isNum(body.amount) ? body.amount : undefined,
      reason: typeof body.reason === 'string' ? body.reason : undefined,
      actorId: ctx.user.id,
    })
    return created(refundView(ctx.db, refund))
  }),

  route('patch', '/admin/refunds/:id', 'admin', async (ctx) => {
    const refund = findRefund(ctx, ctx.db)
    const body = await ctx.body<{ status?: RefundStatus; note?: string; providerRefundId?: string }>()
    if (!body.status || !REFUND_STATUSES.includes(body.status)) throw invalid({ field: 'status', message: 'must be a valid refund status' })
    const providerRefundId = typeof body.providerRefundId === 'string' ? body.providerRefundId : undefined
    if (providerRefundId && providerRefundId.length > 100) throw invalid({ field: 'providerRefundId', message: 'size must be at most 100' })
    updateRefund(ctx.db, refund, { status: body.status, note: noteOf(body), providerRefundId }, { actorId: ctx.user.id })
    return refundView(ctx.db, refund)
  }),
]

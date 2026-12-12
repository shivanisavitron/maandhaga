/** Orders, tracking, cancellation and returns of the mock (docs/api/orders.md, docs/api/returns.md). Pure functions over `DbState`. */
import type { OrderDetail, OrderSummary, Shipment, Tracking } from '../features/orders/types'
import type { ReturnCreateBody, ReturnOptions, ReturnReason, ReturnRequest } from '../features/returns/types'
import type { Address, OrderItem } from '../types/checkout'
import type { DbState, MockUser, StoredOrder, StoredReturn } from './db'
import { badRequest, business, conflict, notFound } from './errors'
import { nextId } from './ids'
import { BUSINESS, priceLines, type CouponUsage, type PriceLine } from './pricing'

const IST_OFFSET_MS = 5.5 * 3_600_000
const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

/** `yyyymmdd` of the Indian calendar day (order numbers use the business date, not the UTC date). */
export function istDateKey(d: Date): string {
  const t = new Date(d.getTime() + IST_OFFSET_MS)
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`
}

export function usageOf(db: DbState, userId: number): (code: string) => CouponUsage {
  return (code) => {
    const used = db.couponUsage[code] ?? []
    return { total: used.length, byUser: used.filter((id) => id === userId).length }
  }
}

function orderNumber(db: DbState, at: Date, digits?: number): string {
  const taken = new Set(db.orders.map((o) => o.orderNumber))
  for (;;) {
    const candidate = `MD-${istDateKey(at)}-${digits ?? 10000 + Math.floor(Math.random() * 90000)}`
    if (!taken.has(candidate)) return candidate
    digits = undefined
  }
}

const CUSTOMER_CANCELLABLE = ['PLACED', 'CONFIRMED', 'PROCESSING']

export interface NewOrder {
  user: MockUser
  address: Address
  lines: PriceLine[]
  couponCode?: string
  note?: string
  placedAt: Date
  /** true for a real checkout: takes the stock and the coupon use. The seed passes false (it is history already). */
  commit: boolean
  digits?: number
}

/** Prices the lines strictly (a bad coupon throws), snapshots items and address and stores a PLACED / COD_PENDING order. */
export function createOrder(db: DbState, input: NewOrder): StoredOrder {
  const priced = priceLines(input.lines, {
    couponCode: input.couponCode,
    method: 'COD',
    stock: db.stock,
    usageOf: usageOf(db, input.user.id),
    strict: true,
  })
  const purchasable = priced.lines.filter((l) => l.purchasable)
  const items: OrderItem[] = purchasable.map((l) => ({
    id: nextId(db, 'orderItem'),
    variantId: l.variantId,
    productId: l.productId,
    productName: l.productName,
    productSlug: l.slug,
    sku: l.sku,
    size: l.size,
    color: l.color,
    imageUrl: l.imageUrl,
    unitPrice: l.unitPrice,
    mrp: l.mrp,
    quantity: l.quantity,
    lineTotal: l.lineTotal,
  }))
  const placedAt = input.placedAt.toISOString()
  const a = input.address
  const order: StoredOrder = {
    id: nextId(db, 'order'),
    orderNumber: orderNumber(db, input.placedAt, input.digits),
    status: 'PLACED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_PENDING',
    subtotal: priced.subtotal,
    discount: priced.discount,
    shipping: priced.shipping,
    codFee: priced.codFee,
    taxIncluded: priced.taxIncluded,
    total: priced.total,
    couponCode: priced.coupon?.valid ? priced.coupon.code : undefined,
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    items,
    shippingAddress: { fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode },
    customerEmail: input.user.email,
    customerPhone: input.user.phone ?? a.phone,
    customerNote: input.note || undefined,
    placedAt,
    canCancel: true,
    userId: input.user.id,
    history: [{ toStatus: 'PLACED', note: 'Order placed (Cash on Delivery)', at: placedAt }],
  }
  if (input.commit) {
    for (const l of purchasable) db.stock[l.variantId] = Math.max(0, (db.stock[l.variantId] ?? 0) - l.quantity)
    if (order.couponCode) (db.couponUsage[order.couponCode] ??= []).push(input.user.id)
  }
  db.orders.push(order)
  return order
}

export function recordStatus(o: StoredOrder, to: string, note: string, at: Date): void {
  o.history.push({ fromStatus: o.status, toStatus: to, note, at: at.toISOString() })
  o.status = to
}

const NEXT_STATUS: Record<string, string | undefined> = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PROCESSING',
  PROCESSING: 'SHIPPED',
  SHIPPED: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
}

/** Stand-in for what the shop staff do in the admin app: moves an order one step along the fulfilment flow. */
export function advanceOrder(db: DbState, o: StoredOrder, at = new Date()): boolean {
  const next = NEXT_STATUS[o.status]
  if (!next) return false
  const iso = at.toISOString()
  switch (next) {
    case 'CONFIRMED':
      recordStatus(o, next, 'Cash on delivery order confirmed', at)
      o.confirmedAt = iso
      break
    case 'PROCESSING':
      recordStatus(o, next, 'Your order is being packed', at)
      break
    case 'SHIPPED': {
      const trackingNumber = `DL${String(100000 + Math.floor(Math.random() * 900000))}`
      const shipment: Shipment = { id: nextId(db, 'shipment'), courier: 'Delhivery', trackingNumber, trackingUrl: `https://track.example.com/${trackingNumber}`, status: 'SHIPPED', shippedAt: iso }
      o.shipment = shipment
      recordStatus(o, next, `Shipped via Delhivery (tracking ${trackingNumber})`, at)
      o.shippedAt = iso
      break
    }
    case 'OUT_FOR_DELIVERY':
      recordStatus(o, next, 'Out for delivery', at)
      if (o.shipment) o.shipment = { ...o.shipment, status: 'OUT_FOR_DELIVERY' }
      break
    case 'DELIVERED':
      recordStatus(o, next, 'Delivered. Cash collected.', at)
      o.deliveredAt = iso
      o.paymentStatus = 'COD_COLLECTED'
      if (o.shipment) o.shipment = { ...o.shipment, status: 'DELIVERED', deliveredAt: iso }
      break
  }
  return true
}

/** Customer cancellation: puts the stock back, gives the coupon use back, writes the history row. */
export function cancelOrder(db: DbState, o: StoredOrder, reason: string | undefined, at = new Date()): void {
  if (!CUSTOMER_CANCELLABLE.includes(o.status)) throw business('CANCELLATION_NOT_ALLOWED', 'This order can no longer be cancelled.')
  for (const item of o.items) db.stock[item.variantId] = (db.stock[item.variantId] ?? 0) + item.quantity
  if (o.couponCode) {
    const used = db.couponUsage[o.couponCode] ?? []
    const at0 = used.indexOf(o.userId)
    if (at0 >= 0) used.splice(at0, 1)
  }
  const why = reason?.trim() || 'Cancelled by the customer'
  recordStatus(o, 'CANCELLED', why, at)
  o.cancelledAt = at.toISOString()
  o.cancelReason = why
}

// ---- DTOs ------------------------------------------------------------------------------------------------------------

export function orderDto(o: StoredOrder): OrderDetail {
  const { userId: _userId, history: _history, ...rest } = o
  void _userId
  void _history
  return { ...rest, canCancel: CUSTOMER_CANCELLABLE.includes(o.status) }
}

export function orderSummary(o: StoredOrder): OrderSummary {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    total: o.total,
    itemCount: o.itemCount,
    preview: o.items.slice(0, 3).map((i) => ({ productName: i.productName, size: i.size, color: i.color, imageUrl: i.imageUrl, quantity: i.quantity })),
    placedAt: o.placedAt,
    canCancel: CUSTOMER_CANCELLABLE.includes(o.status),
  }
}

export function trackingDto(o: StoredOrder): Tracking {
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    paymentStatus: o.paymentStatus,
    placedAt: o.placedAt,
    deliveredAt: o.deliveredAt,
    history: o.history,
    shipment: o.shipment,
  }
}

export function findOwnOrder(db: DbState, userId: number, number: string): StoredOrder {
  const order = db.orders.find((o) => o.orderNumber === number && o.userId === userId)
  if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found.')
  return order
}

// ---- returns ---------------------------------------------------------------------------------------------------------

export const RETURN_REASONS: ReturnReason[] = [
  { code: 'WRONG_SIZE', label: 'Size or fit is not right' },
  { code: 'DAMAGED_OR_DEFECTIVE', label: 'Damaged or defective' },
  { code: 'WRONG_ITEM_RECEIVED', label: 'Wrong item received' },
  { code: 'NOT_AS_DESCRIBED', label: 'Not as described' },
  { code: 'COLOUR_DIFFERENT', label: 'Colour is different from the photos' },
  { code: 'QUALITY_ISSUE', label: 'Quality is not what I expected' },
  { code: 'CHANGED_MIND', label: 'I changed my mind' },
  { code: 'OTHER', label: 'Something else' },
]

const OPEN_RETURN = ['REQUESTED', 'APPROVED', 'PICKED_UP']

/** The window runs until the end of the Indian calendar day `windowDays` after delivery ("day 7" is fine). */
export function returnableUntil(deliveredAt: string, windowDays = BUSINESS.returnsWindowDays): string {
  const t = new Date(Date.parse(deliveredAt) + IST_OFFSET_MS)
  const endOfDayIst = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + windowDays + 1) - IST_OFFSET_MS - 1
  return new Date(endOfDayIst).toISOString()
}

function lineUsage(db: DbState, orderItemId: number) {
  const mine = db.returns.filter((r) => r.orderItemId === orderItemId)
  return {
    used: mine.filter((r) => r.status !== 'REJECTED').reduce((n, r) => n + r.quantity, 0),
    open: mine.some((r) => OPEN_RETURN.includes(r.status)),
  }
}

export function returnOptions(db: DbState, o: StoredOrder, now = Date.now()): ReturnOptions {
  const items = o.items.map((i) => {
    const { used, open } = lineUsage(db, i.id)
    return {
      orderItemId: i.id,
      productName: i.productName,
      size: i.size,
      color: i.color,
      imageUrl: i.imageUrl,
      unitPrice: i.unitPrice,
      orderedQuantity: i.quantity,
      returnableQuantity: open ? 0 : Math.max(0, i.quantity - used),
      hasOpenRequest: open,
    }
  })
  const until = o.deliveredAt ? returnableUntil(o.deliveredAt) : undefined
  let eligible = true
  let reasonCode: string | undefined
  let reasonMessage: string | undefined
  if (o.status !== 'DELIVERED' && o.status !== 'RETURN_REQUESTED') {
    eligible = false
    reasonCode = 'RETURN_NOT_ALLOWED'
    reasonMessage = 'Only delivered orders can be returned.'
  } else if (until && now > Date.parse(until)) {
    eligible = false
    reasonCode = 'RETURN_WINDOW_EXPIRED'
    reasonMessage = `The ${BUSINESS.returnsWindowDays}-day return window for this order has ended.`
  } else if (items.every((i) => i.returnableQuantity === 0)) {
    eligible = false
    reasonCode = 'RETURN_QUANTITY_EXCEEDED'
    reasonMessage = 'There is nothing left to return on this order.'
  }
  return { orderNumber: o.orderNumber, orderStatus: o.status, eligible, reasonCode, reasonMessage, windowDays: BUSINESS.returnsWindowDays, returnableUntil: until, items, reasons: RETURN_REASONS }
}

export function createReturn(db: DbState, user: MockUser, o: StoredOrder, body: ReturnCreateBody, now = new Date()): StoredReturn {
  const item = o.items.find((i) => i.id === body.orderItemId)
  if (!item) throw notFound('ORDER_ITEM_NOT_FOUND', 'That item is not part of this order.')
  const reason = RETURN_REASONS.find((r) => r.code === body.reason)!
  if (reason.code === 'OTHER' && !body.comments?.trim()) throw badRequest('COMMENTS_REQUIRED', 'Please tell us more about the problem.')
  if (o.status !== 'DELIVERED' && o.status !== 'RETURN_REQUESTED') throw business('RETURN_NOT_ALLOWED', 'Only delivered orders can be returned.')
  if (o.deliveredAt && now.getTime() > Date.parse(returnableUntil(o.deliveredAt))) throw business('RETURN_WINDOW_EXPIRED', `The ${BUSINESS.returnsWindowDays}-day return window for this order has ended.`)
  const { used, open } = lineUsage(db, item.id)
  if (open) throw conflict('RETURN_ALREADY_OPEN', 'There is already an open return request for this item.')
  if (body.quantity > item.quantity - used) throw business('RETURN_QUANTITY_EXCEEDED', `You can return at most ${item.quantity - used} of this item.`)

  const iso = now.toISOString()
  const request: ReturnRequest = {
    id: nextId(db, 'ret'),
    orderId: o.id,
    orderNumber: o.orderNumber,
    orderItemId: item.id,
    productName: item.productName,
    sku: item.sku,
    size: item.size,
    color: item.color,
    imageUrl: item.imageUrl,
    unitPrice: item.unitPrice,
    quantity: body.quantity,
    type: body.type ?? 'RETURN',
    reason: reason.code,
    reasonLabel: reason.label,
    comments: body.comments?.trim() || undefined,
    status: 'REQUESTED',
    refunds: [],
    createdAt: iso,
    updatedAt: iso,
  }
  const stored: StoredReturn = { ...request, userId: user.id }
  db.returns.push(stored)
  if (o.status === 'DELIVERED') recordStatus(o, 'RETURN_REQUESTED', 'Return requested by the customer', now)
  return stored
}

export function returnDto(r: StoredReturn): ReturnRequest {
  const { userId: _userId, ...rest } = r
  void _userId
  return rest
}

export const DAYS = (n: number) => n * DAY_MS

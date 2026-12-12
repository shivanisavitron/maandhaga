/**
 * Read side of the mock API: turns stored records into the DTO shapes of docs/api/*.md. Computed fields the UI renders
 * buttons from (allowedNextStatuses, allowedActions, allowedStatuses, refundableRemaining, coupon status, banner `live`,
 * effectiveThreshold/lowStock, ...) are derived here, never stored. Absent values are `undefined` so JSON omits them.
 */
import type { AdminProduct, AdminProductListItem, Category, InventoryRow, ProductVariant } from '../types/catalog'
import type { AdminOrder, AdminOrderRow, OrderStatus } from '../features/orders/types'
import type { AdminReturn, ReturnAction } from '../features/returns/types'
import type { Refund, RefundStatus } from '../features/refunds/types'
import type { AdminCoupon, CouponStatus } from '../features/coupons/types'
import type { Banner } from '../features/banners/api'
import type { Collection } from '../features/collections/api'
import type { CustomerDetail, CustomerListItem } from '../features/customers/types'
import type { AdminReview } from '../features/reviews/types'
import type { AdminUser } from '../features/users/api'
import type { Db, CollectionRecord, CouponRecord, OrderRecord, RefundRecord, ReturnRecord, ReviewRecord, UserRecord } from './db'
import { num } from './settingsCatalog'

export const IST_OFFSET_MS = 5.5 * 3_600_000

/** Indian calendar day (`yyyy-MM-dd`) of an instant. */
export function istDay(ts: number | string): string {
  const t = typeof ts === 'string' ? Date.parse(ts) : ts
  return new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10)
}

export const money = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/** docs/api/adminops.md, "Revenue definition". */
export const REVENUE_STATUSES: OrderStatus[] = ['PLACED', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']

export function isRevenue(status: OrderStatus): boolean {
  return REVENUE_STATUSES.includes(status)
}

// ---- catalog ---------------------------------------------------------------------------------------------------------

export function categoryView(db: Db, c: Db['categories'][number]): Category {
  return { ...c, productCount: db.products.filter((p) => p.categoryId === c.id).length, children: [] }
}

export function productView(db: Db, p: AdminProduct): AdminProduct {
  const images = [...p.images].sort((a, b) => Number(b.primary) - Number(a.primary) || a.sortOrder - b.sortOrder)
  return { ...p, images, categoryName: db.categories.find((c) => c.id === p.categoryId)?.name }
}

export function productListItem(db: Db, p: AdminProduct): AdminProductListItem {
  const primary = p.images.find((i) => i.primary) ?? [...p.images].sort((a, b) => a.sortOrder - b.sortOrder)[0]
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    skuBase: p.skuBase,
    categoryId: p.categoryId,
    categoryName: db.categories.find((c) => c.id === p.categoryId)?.name,
    mrp: p.mrp,
    salePrice: p.salePrice,
    discountPct: p.discountPct,
    status: p.status,
    imageUrl: primary?.url,
    variantCount: p.variants.length,
    totalAvailable: p.variants.filter((v) => v.active).reduce((sum, v) => sum + v.available, 0),
    soldCount: p.soldCount,
    featured: p.featured,
    festive: p.festive,
    newArrival: p.newArrival,
    updatedAt: p.updatedAt,
  }
}

export function inventoryRow(db: Db, p: AdminProduct, v: ProductVariant): InventoryRow {
  const effective = v.lowStockThreshold ?? num(db.settings, 'inventory.lowStockThreshold')
  return {
    variantId: v.id,
    productId: p.id,
    productName: p.name,
    sku: v.sku,
    sizeLabel: v.sizeLabel,
    colorName: v.colorName,
    onHand: v.onHand,
    reserved: v.reserved,
    available: v.available,
    lowStockThreshold: v.lowStockThreshold,
    effectiveThreshold: effective,
    lowStock: v.available <= effective,
    variantActive: v.active,
    updatedAt: p.updatedAt,
  }
}

export function findVariant(db: Db, variantId: number): { product: AdminProduct; variant: ProductVariant } | null {
  for (const product of db.products) {
    const variant = product.variants.find((v) => v.id === variantId)
    if (variant) return { product, variant }
  }
  return null
}

/** The recomputation `ReviewService.recomputeProductRating` does after every moderation change. */
export function recomputeRating(db: Db, productId: number): void {
  const product = db.products.find((p) => p.id === productId)
  if (!product) return
  const approved = db.reviews.filter((r) => r.productId === productId && r.status === 'APPROVED')
  product.reviewCount = approved.length
  product.avgRating = approved.length === 0 ? undefined : money(approved.reduce((s, r) => s + r.rating, 0) / approved.length)
}

// ---- orders ----------------------------------------------------------------------------------------------------------

/** Status machine (docs/PLAN.md section 7). */
export const TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING_PAYMENT: ['PLACED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED'],
  PLACED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: ['RETURN_REQUESTED'],
  RETURN_REQUESTED: ['RETURNED', 'DELIVERED'],
  RETURNED: ['REFUNDED'],
}

/** The statuses an admin may choose by hand on the order screen (the rest belong to checkout / the returns flow). */
const ADMIN_SETTABLE: OrderStatus[] = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']

export function allowedNext(status: OrderStatus): OrderStatus[] {
  return (TRANSITIONS[status] ?? []).filter((s) => ADMIN_SETTABLE.includes(s))
}

export function customerOf(db: Db, id: number): UserRecord | undefined {
  return db.users.find((u) => u.id === id)
}

export function orderRow(db: Db, rec: OrderRecord): AdminOrderRow {
  const customer = customerOf(db, rec.customerId)
  const o = rec.order
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    total: o.total,
    itemCount: o.itemCount,
    customerName: customer?.name ?? o.shippingAddress.fullName,
    customerEmail: customer?.email ?? o.customerEmail,
    customerPhone: o.customerPhone,
    placedAt: o.placedAt,
  }
}

export function adminOrderView(db: Db, rec: OrderRecord): AdminOrder {
  const customer = customerOf(db, rec.customerId)
  const o = rec.order
  const latest = rec.shipments[0]
  return {
    order: { ...o, shipment: latest, canCancel: ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PROCESSING'].includes(o.status) },
    customer: { id: rec.customerId, name: customer?.name ?? o.shippingAddress.fullName, email: customer?.email ?? o.customerEmail ?? '', phone: customer?.phone },
    payment: rec.payment,
    history: rec.history.map((h) => ({ ...h, actorName: h.actorUserId ? (customerOf(db, h.actorUserId)?.name ?? h.actorName) : undefined })),
    shipments: rec.shipments,
    allowedNextStatuses: allowedNext(o.status),
  }
}

// ---- returns and refunds ---------------------------------------------------------------------------------------------

export const RETURN_REASONS: { code: string; label: string }[] = [
  { code: 'WRONG_SIZE', label: 'Size or fit is not right' },
  { code: 'DAMAGED_OR_DEFECTIVE', label: 'Item is damaged or defective' },
  { code: 'WRONG_ITEM_RECEIVED', label: 'Received the wrong item' },
  { code: 'NOT_AS_DESCRIBED', label: 'Not as described' },
  { code: 'COLOUR_DIFFERENT', label: 'Colour looks different' },
  { code: 'QUALITY_ISSUE', label: 'Quality is not what I expected' },
  { code: 'CHANGED_MIND', label: 'Changed my mind' },
  { code: 'OTHER', label: 'Other' },
]

const RETURN_ACTIONS: Record<string, ReturnAction[]> = {
  REQUESTED: ['APPROVE', 'REJECT'],
  APPROVED: ['REJECT', 'MARK_PICKED_UP', 'MARK_RECEIVED'],
  PICKED_UP: ['MARK_RECEIVED'],
  RECEIVED: ['CLOSE'],
}

export function allowedReturnActions(status: string): ReturnAction[] {
  return RETURN_ACTIONS[status] ?? []
}

const REFUND_NEXT: Record<string, RefundStatus[]> = {
  REQUESTED: ['APPROVED', 'FAILED'],
  APPROVED: ['PROCESSING', 'FAILED'],
  PROCESSING: ['REFUNDED', 'FAILED'],
}

export function allowedRefundStatuses(status: string): RefundStatus[] {
  return REFUND_NEXT[status] ?? []
}

export function orderOf(db: Db, orderId: number): OrderRecord | undefined {
  return db.orders.find((o) => o.id === orderId)
}

export function returnView(db: Db, r: ReturnRecord): AdminReturn {
  const rec = orderOf(db, r.orderId)!
  const o = rec.order
  const item = o.items.find((i) => i.id === r.orderItemId)!
  const customer = customerOf(db, rec.customerId)
  return {
    id: r.id,
    orderId: o.id,
    orderNumber: o.orderNumber,
    orderStatus: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    orderTotal: o.total,
    deliveredAt: o.deliveredAt,
    customerId: customer?.id,
    customerName: customer?.name,
    customerEmail: customer?.email,
    customerPhone: customer?.phone ?? o.customerPhone,
    orderItemId: item.id,
    productName: item.productName,
    sku: item.sku,
    size: item.size,
    color: item.color,
    imageUrl: item.imageUrl,
    unitPrice: item.unitPrice,
    orderedQuantity: item.quantity,
    quantity: r.quantity,
    type: r.type,
    reason: r.reason,
    reasonLabel: RETURN_REASONS.find((x) => x.code === r.reason)?.label ?? r.reason,
    comments: r.comments,
    status: r.status,
    adminNote: r.adminNote,
    allowedActions: allowedReturnActions(r.status),
    restockedQuantity: r.restockedQuantity,
    refunds: db.refunds
      .filter((f) => f.returnId === r.id)
      .map((f) => ({ id: f.id, amount: f.amount, status: f.status, processedAt: f.processedAt })),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }
}

/** What can still be refunded on the order's payment: FAILED refunds do not count. */
export function refundableRemaining(db: Db, rec: OrderRecord): number {
  const used = db.refunds.filter((f) => f.orderId === rec.id && f.status !== 'FAILED').reduce((s, f) => s + f.amount, 0)
  return money(Math.max(0, rec.payment.amount - used))
}

export function refundView(db: Db, f: RefundRecord): Refund {
  const rec = orderOf(db, f.orderId)!
  const customer = customerOf(db, rec.customerId)
  const actor = f.actorUserId ? customerOf(db, f.actorUserId) : undefined
  return {
    id: f.id,
    orderId: rec.id,
    orderNumber: rec.order.orderNumber,
    customerName: customer?.name,
    customerEmail: customer?.email,
    paymentId: rec.payment.id,
    paymentProvider: rec.payment.provider === 'RAZORPAY' ? 'RAZORPAY' : 'COD',
    paymentStatus: rec.order.paymentStatus,
    paymentAmount: rec.payment.amount,
    refundableRemaining: refundableRemaining(db, rec),
    returnId: f.returnId,
    amount: f.amount,
    status: f.status,
    offline: rec.payment.provider === 'COD',
    providerRefundId: f.providerRefundId,
    reason: f.reason,
    processedAt: f.processedAt,
    actorUserId: f.actorUserId,
    actorName: actor?.name,
    allowedStatuses: allowedRefundStatuses(f.status),
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }
}

// ---- coupons, banners, collections ------------------------------------------------------------------------------------

export function couponStatus(c: CouponRecord, now = Date.now()): CouponStatus {
  if (!c.enabled) return 'DISABLED'
  if (c.expiresAt && Date.parse(c.expiresAt) < now) return 'EXPIRED'
  if (c.startsAt && Date.parse(c.startsAt) > now) return 'SCHEDULED'
  if (c.usageLimit !== undefined && c.usedCount >= c.usageLimit) return 'EXHAUSTED'
  return 'ACTIVE'
}

export function couponView(c: CouponRecord): AdminCoupon {
  return { ...c, status: couponStatus(c) }
}

export function bannerView(b: Omit<Banner, 'live'>, now = Date.now()): Banner {
  const started = !b.startsAt || Date.parse(b.startsAt) <= now
  const notEnded = !b.endsAt || Date.parse(b.endsAt) > now
  return { ...b, live: b.active && started && notEnded }
}

export function collectionView(c: CollectionRecord): Collection {
  const { productIds, ...rest } = c
  return { ...rest, productCount: productIds.length }
}

// ---- customers, reviews, users ----------------------------------------------------------------------------------------

export function customerListItem(db: Db, u: UserRecord): CustomerListItem {
  const orders = db.orders.filter((o) => o.customerId === u.id)
  const lastOrderAt = orders.map((o) => o.order.placedAt).sort().at(-1)
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    status: u.status,
    emailVerified: u.emailVerified,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    orderCount: orders.length,
    lifetimeValue: money(orders.filter((o) => isRevenue(o.order.status)).reduce((s, o) => s + o.order.total, 0)),
    lastOrderAt,
  }
}

export function customerDetail(db: Db, u: UserRecord): CustomerDetail {
  const base = customerListItem(db, u)
  const last = db.orders
    .filter((o) => o.customerId === u.id)
    .sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt))[0]
  return {
    ...base,
    addresses: u.addresses,
    lastOrder: last
      ? {
          id: last.id,
          orderNumber: last.order.orderNumber,
          status: last.order.status,
          paymentMethod: last.order.paymentMethod,
          paymentStatus: last.order.paymentStatus,
          totalAmount: last.order.total,
          itemCount: last.order.itemCount,
          placedAt: last.order.placedAt,
        }
      : undefined,
  }
}

export function reviewView(db: Db, r: ReviewRecord): AdminReview {
  const product = db.products.find((p) => p.id === r.productId)
  const reviewer = db.users.find((u) => u.id === r.reviewerId)
  return {
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    status: r.status,
    verifiedPurchase: r.verifiedPurchase,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    product: { id: r.productId, name: product?.name ?? 'Removed product', slug: product?.slug ?? '' },
    reviewer: { id: r.reviewerId, name: reviewer?.name ?? 'Former customer', email: reviewer?.email ?? '' },
  }
}

export function userView(u: UserRecord): AdminUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    roles: [u.role],
    status: u.status,
    emailVerified: u.emailVerified,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  }
}

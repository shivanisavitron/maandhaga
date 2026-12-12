/** Admin operations (docs/api/adminops.md, docs/api/cart.md "Admin coupons"): dashboard, customers, reviews, newsletter, coupons. */
import type { DashboardSummary, RecentOrder, SalesPoint, SalesSeries, TopProduct } from '../../features/dashboard/types'
import type { OrderStatus } from '../../features/orders/types'
import type { CouponRecord, Db } from '../db'
import { iso } from '../domain'
import { badRequest, business, conflict, invalid, notFound } from '../errors'
import { nextId } from '../ids'
import { created, pageOf, Raw, route, type Ctx } from '../mockHttp'
import { num } from '../settingsCatalog'
import { Checks, blankToUndefined, by, isNum } from '../util'
import { couponView, customerDetail, customerListItem, inventoryRow, isRevenue, istDay, money, orderRow, recomputeRating, reviewView } from '../views'

// ---- dashboard -------------------------------------------------------------------------------------------------------

const ALL_STATUSES: OrderStatus[] = [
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

const DAY = 86_400_000

function summary(db: Db): DashboardSummary {
  const now = Date.now()
  const today = istDay(now)
  const month = today.slice(0, 7)
  const revenue = db.orders.filter((o) => isRevenue(o.order.status))
  const sum = (rows: typeof revenue) => money(rows.reduce((s, o) => s + o.order.total, 0))
  const todays = revenue.filter((o) => istDay(o.order.placedAt) === today)
  const months = revenue.filter((o) => istDay(o.order.placedAt).startsWith(month))
  const ordersByStatus = Object.fromEntries(ALL_STATUSES.map((s) => [s, db.orders.filter((o) => o.order.status === s).length])) as Partial<Record<OrderStatus, number>>
  const low = db.products.flatMap((p) => p.variants.filter((v) => v.active).map((v) => inventoryRow(db, p, v))).filter((r) => r.lowStock)
  const customers = db.users.filter((u) => u.role === 'CUSTOMER')
  return {
    totalRevenue: sum(revenue),
    todayRevenue: sum(todays),
    monthRevenue: sum(months),
    totalOrders: db.orders.length,
    todayOrders: todays.length,
    monthOrders: months.length,
    pendingOrders: db.orders.filter((o) => ['PLACED', 'CONFIRMED', 'PROCESSING'].includes(o.order.status)).length,
    completedOrders: db.orders.filter((o) => o.order.status === 'DELIVERED').length,
    totalCustomers: customers.length,
    newCustomersThisMonth: customers.filter((u) => istDay(u.createdAt).startsWith(month)).length,
    lowStockProducts: new Set(low.map((r) => r.productId)).size,
    lowStockVariants: low.length,
    lowStockThreshold: num(db.settings, 'inventory.lowStockThreshold'),
    pendingReviews: db.reviews.filter((r) => r.status === 'PENDING').length,
    newsletterSubscribers: db.subscribers.filter((s) => s.status === 'SUBSCRIBED').length,
    ordersByStatus,
    timeZone: 'Asia/Kolkata',
    asOf: new Date(now).toISOString(),
  }
}

/** The bucket keys of a range on the Indian calendar, oldest first, ending with today / this month. */
function bucketKeys(range: '7d' | '30d' | '12m', now: number): string[] {
  if (range === '12m') {
    const [y, m] = istDay(now).slice(0, 7).split('-').map(Number)
    return Array.from({ length: 12 }, (_, i) => {
      const index = y * 12 + (m - 1) - (11 - i)
      return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
    })
  }
  const count = range === '7d' ? 7 : 30
  return Array.from({ length: count }, (_, i) => istDay(now - (count - 1 - i) * DAY))
}

function sales(db: Db, range: '7d' | '30d' | '12m'): SalesSeries {
  const now = Date.now()
  const keys = bucketKeys(range, now)
  const monthly = range === '12m'
  const keyOf = (iso: string) => (monthly ? istDay(iso).slice(0, 7) : istDay(iso))
  const inWindow = db.orders.filter((o) => isRevenue(o.order.status) && keys.includes(keyOf(o.order.placedAt)))
  const points: SalesPoint[] = keys.map((period) => {
    const rows = inWindow.filter((o) => keyOf(o.order.placedAt) === period)
    return { period, revenue: money(rows.reduce((s, o) => s + o.order.total, 0)), orders: rows.length }
  })
  const byProduct = new Map<number, TopProduct>()
  for (const o of inWindow) {
    for (const item of o.order.items) {
      if (item.productId === undefined) continue
      const product = db.products.find((p) => p.id === item.productId)
      const row = byProduct.get(item.productId) ?? {
        productId: item.productId,
        name: product?.name ?? item.productName,
        slug: product?.slug ?? item.productSlug,
        imageUrl: product?.images.find((i) => i.primary)?.url ?? item.imageUrl,
        unitsSold: 0,
        revenue: 0,
      }
      row.unitsSold += item.quantity
      row.revenue = money(row.revenue + item.lineTotal)
      byProduct.set(item.productId, row)
    }
  }
  const topProducts = [...byProduct.values()].sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue).slice(0, 5)
  return {
    range,
    granularity: monthly ? 'MONTH' : 'DAY',
    from: keys[0],
    to: keys[keys.length - 1],
    timeZone: 'Asia/Kolkata',
    points,
    totalRevenue: money(points.reduce((s, p) => s + p.revenue, 0)),
    totalOrders: points.reduce((s, p) => s + p.orders, 0),
    topProducts,
  }
}

export const dashboardHandlers = [
  route('get', '/admin/dashboard/summary', 'admin', (ctx) => summary(ctx.db)),

  route('get', '/admin/dashboard/sales', 'admin', (ctx) => {
    const range = ctx.str('range') || '7d'
    if (range !== '7d' && range !== '30d' && range !== '12m') throw badRequest('INVALID_RANGE', 'The range must be 7d, 30d or 12m.')
    return sales(ctx.db, range)
  }),

  route('get', '/admin/dashboard/recent-orders', 'admin', (ctx): RecentOrder[] => {
    const limit = Math.min(50, Math.max(1, ctx.int('limit', 10)))
    return [...ctx.db.orders]
      .sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt) || b.id - a.id)
      .slice(0, limit)
      .map((rec) => {
        const row = orderRow(ctx.db, rec)
        return {
          id: row.id,
          orderNumber: row.orderNumber,
          customerName: row.customerName,
          customerEmail: row.customerEmail,
          status: row.status,
          paymentMethod: row.paymentMethod,
          paymentStatus: row.paymentStatus,
          totalAmount: row.total,
          placedAt: row.placedAt,
        }
      })
  }),
]

// ---- customers -------------------------------------------------------------------------------------------------------

const SORT_FIELDS = ['createdAt', 'name', 'email', 'lastLoginAt']

function findCustomer(ctx: Ctx) {
  const user = ctx.db.users.find((u) => u.id === ctx.id() && u.role === 'CUSTOMER')
  if (!user) throw notFound('CUSTOMER_NOT_FOUND', 'Customer not found.')
  return user
}

export const customerHandlers = [
  route('get', '/admin/customers', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const status = ctx.str('status')
    if (status && status !== 'ACTIVE' && status !== 'BLOCKED') throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'status'.`)
    const [field, dir] = (ctx.str('sort') || 'createdAt,desc').split(',')
    if (!SORT_FIELDS.includes(field) || (dir !== undefined && dir !== 'asc' && dir !== 'desc')) throw badRequest('INVALID_SORT', 'Sort by createdAt, name, email or lastLoginAt, ascending or descending.')
    const sign = dir === 'asc' ? 1 : -1
    const { page, size } = ctx.paging()
    const rows = ctx.db.users
      .filter((u) => u.role === 'CUSTOMER')
      .filter((u) => !status || u.status === status)
      .filter((u) => !q || [u.name, u.email, u.phone ?? ''].some((v) => v.toLowerCase().includes(q)))
      .map((u) => customerListItem(ctx.db, u))
      .sort((a, b) => {
        const x = (a as unknown as Record<string, string | undefined>)[field]
        const y = (b as unknown as Record<string, string | undefined>)[field]
        // A missing lastLoginAt sorts last ascending and first descending.
        if (x === undefined && y === undefined) return 0
        if (x === undefined) return sign
        if (y === undefined) return -sign
        return field === 'name' || field === 'email' ? sign * x.localeCompare(y) : sign * (x < y ? -1 : x > y ? 1 : 0)
      })
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/customers/:id', 'admin', (ctx) => customerDetail(ctx.db, findCustomer(ctx))),

  route('get', '/admin/customers/:id/orders', 'admin', (ctx) => {
    const user = findCustomer(ctx)
    const status = ctx.str('status')
    if (status && !ALL_STATUSES.includes(status as OrderStatus)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'status'.`)
    const { page, size } = ctx.paging()
    const rows = ctx.db.orders
      .filter((o) => o.customerId === user.id && (!status || o.order.status === status))
      .sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt) || b.id - a.id)
      .map((o) => ({
        id: o.id,
        orderNumber: o.order.orderNumber,
        status: o.order.status,
        paymentMethod: o.order.paymentMethod,
        paymentStatus: o.order.paymentStatus,
        totalAmount: o.order.total,
        itemCount: o.order.itemCount,
        placedAt: o.order.placedAt,
        deliveredAt: o.order.deliveredAt,
      }))
    return pageOf(rows, page, size)
  }),

  route('patch', '/admin/customers/:id/status', 'admin', async (ctx) => {
    const id = ctx.id()
    if (id === ctx.user.id) throw business('CANNOT_MODIFY_OWN_ACCOUNT', 'You cannot change your own account.')
    const user = ctx.db.users.find((u) => u.id === id)
    if (!user) throw notFound('CUSTOMER_NOT_FOUND', 'Customer not found.')
    if (user.role === 'SUPER_ADMIN') throw business('CANNOT_MODIFY_SUPER_ADMIN', 'A super admin account cannot be changed here.')
    if (user.role !== 'CUSTOMER') throw business('NOT_A_CUSTOMER', 'This is a staff account: manage it under Users (super admin).')
    const body = await ctx.body<{ status?: string }>()
    if (body.status !== 'ACTIVE' && body.status !== 'BLOCKED') throw invalid({ field: 'status', message: 'must be ACTIVE or BLOCKED' })
    user.status = body.status
    return customerDetail(ctx.db, user)
  }),
]

// ---- reviews ---------------------------------------------------------------------------------------------------------

export const reviewHandlers = [
  route('get', '/admin/reviews', 'admin', (ctx) => {
    const status = ctx.str('status')
    if (status && !['PENDING', 'APPROVED', 'REJECTED'].includes(status)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'status'.`)
    const { page, size } = ctx.paging()
    const rows = ctx.db.reviews
      .filter((r) => !status || r.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((r) => reviewView(ctx.db, r))
    return pageOf(rows, page, size)
  }),

  route('patch', '/admin/reviews/:id', 'admin', async (ctx) => {
    const review = ctx.db.reviews.find((r) => r.id === ctx.id())
    if (!review) throw notFound('REVIEW_NOT_FOUND', 'Review not found.')
    const body = await ctx.body<{ status?: string }>()
    if (!body.status) throw invalid({ field: 'status', message: 'must not be null' })
    if (body.status !== 'APPROVED' && body.status !== 'REJECTED') throw badRequest('INVALID_REVIEW_STATUS', 'A review can only be approved or rejected.')
    review.status = body.status
    review.updatedAt = iso()
    recomputeRating(ctx.db, review.productId)
    return reviewView(ctx.db, review)
  }),

  route('delete', '/admin/reviews/:id', 'admin', (ctx) => {
    const review = ctx.db.reviews.find((r) => r.id === ctx.id())
    if (!review) throw notFound('REVIEW_NOT_FOUND', 'Review not found.')
    ctx.db.reviews = ctx.db.reviews.filter((r) => r.id !== review.id)
    recomputeRating(ctx.db, review.productId)
    return null
  }),
]

// ---- newsletter ------------------------------------------------------------------------------------------------------

function subscribers(ctx: Ctx) {
  const q = ctx.str('q').toLowerCase()
  const status = ctx.str('status')
  if (status && status !== 'SUBSCRIBED' && status !== 'UNSUBSCRIBED') throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'status'.`)
  return ctx.db.subscribers.filter((s) => (!status || s.status === status) && (!q || s.email.toLowerCase().includes(q)))
}

/** RFC 4180 field, with the spreadsheet-formula guard of the real export. */
function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export const newsletterHandlers = [
  route('get', '/admin/newsletter', 'admin', (ctx) => {
    const { page, size } = ctx.paging()
    return pageOf(
      subscribers(ctx).sort((a, b) => b.subscribedAt.localeCompare(a.subscribedAt) || b.id - a.id),
      page,
      size,
    )
  }),

  route('get', '/admin/newsletter/export', 'admin', (ctx) => {
    const rows = subscribers(ctx).sort(by((s) => s.subscribedAt, (s) => s.id))
    const lines = ['email,status,subscribed_at,unsubscribed_at', ...rows.map((s) => [s.email, s.status, s.subscribedAt, s.unsubscribedAt ?? ''].map(csvField).join(','))]
    return new Raw(
      new Response(lines.join('\r\n') + '\r\n', {
        headers: {
          'Content-Type': 'text/csv;charset=UTF-8',
          'Content-Disposition': `attachment; filename="newsletter-subscribers-${istDay(Date.now())}.csv"`,
          'Cache-Control': 'no-store',
        },
      }),
    )
  }),
]

// ---- coupons ---------------------------------------------------------------------------------------------------------

interface CouponBody {
  code?: string
  description?: string | null
  type?: string
  value?: number
  maxDiscount?: number | null
  minOrderAmount?: number | null
  startsAt?: string | null
  expiresAt?: string | null
  usageLimit?: number | null
  perUserLimit?: number | null
  enabled?: boolean | null
}

const decimals2 = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6

function couponFields(db: Db, body: CouponBody, selfId?: number) {
  const c = new Checks()
  const code = c.text(body, 'code', { required: true }).toUpperCase()
  if (code && !/^[A-Z0-9_-]{3,40}$/.test(code)) c.add('code', 'must be 3 to 40 letters, digits, - or _')
  if (body.type !== 'PERCENT' && body.type !== 'FIXED') c.add('type', 'must be PERCENT or FIXED')
  if (!isNum(body.value) || body.value <= 0) c.add('value', 'must be greater than 0')
  else if (!decimals2(body.value)) c.add('value', 'at most 2 decimal places')
  if (isNum(body.maxDiscount) && body.maxDiscount <= 0) c.add('maxDiscount', 'must be greater than 0')
  if (isNum(body.minOrderAmount) && body.minOrderAmount < 0) c.add('minOrderAmount', 'must not be negative')
  if (isNum(body.usageLimit) && body.usageLimit < 1) c.add('usageLimit', 'must be at least 1')
  if (isNum(body.perUserLimit) && body.perUserLimit < 1) c.add('perUserLimit', 'must be at least 1')
  const description = blankToUndefined(body.description)
  if (description && description.length > 255) c.add('description', 'size must be at most 255')
  c.throwIfAny()
  if (body.type === 'PERCENT' && ((body.value as number) < 1 || (body.value as number) > 100)) throw badRequest('INVALID_COUPON_VALUE', 'A percentage coupon must be between 1 and 100.')
  const startsAt = blankToUndefined(body.startsAt)
  const expiresAt = blankToUndefined(body.expiresAt)
  if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) throw badRequest('INVALID_COUPON_DATES', 'The expiry must be after the start.')
  if (db.coupons.some((x) => x.id !== selfId && x.code === code)) throw conflict('COUPON_CODE_EXISTS', `The code ${code} already exists.`)
  return { code, description, startsAt, expiresAt }
}

function findCoupon(ctx: Ctx): CouponRecord {
  const coupon = ctx.db.coupons.find((c) => c.id === ctx.id())
  if (!coupon) throw notFound('COUPON_NOT_FOUND', 'Coupon not found.')
  return coupon
}

export const couponHandlers = [
  route('get', '/admin/coupons', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const enabled = ctx.str('enabled')
    const { page, size } = ctx.paging()
    const rows = ctx.db.coupons
      .filter((c) => !q || c.code.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q))
      .filter((c) => !enabled || c.enabled === (enabled === 'true'))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map(couponView)
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/coupons/:id', 'admin', (ctx) => couponView(findCoupon(ctx))),

  route('post', '/admin/coupons', 'admin', async (ctx) => {
    const body = await ctx.body<CouponBody>()
    const f = couponFields(ctx.db, body)
    const at = iso()
    const coupon: CouponRecord = {
      id: nextId(ctx.db, 'coupon'),
      code: f.code,
      description: f.description,
      type: body.type as 'PERCENT' | 'FIXED',
      value: body.value as number,
      maxDiscount: body.type === 'PERCENT' && isNum(body.maxDiscount) ? body.maxDiscount : undefined,
      minOrderAmount: isNum(body.minOrderAmount) ? body.minOrderAmount : 0,
      startsAt: f.startsAt,
      expiresAt: f.expiresAt,
      usageLimit: isNum(body.usageLimit) ? body.usageLimit : undefined,
      perUserLimit: isNum(body.perUserLimit) ? body.perUserLimit : undefined,
      usedCount: 0,
      enabled: body.enabled !== false,
      createdAt: at,
      updatedAt: at,
    }
    ctx.db.coupons.push(coupon)
    return created(couponView(coupon))
  }),

  route('put', '/admin/coupons/:id', 'admin', async (ctx) => {
    const coupon = findCoupon(ctx)
    const body = await ctx.body<CouponBody>()
    const f = couponFields(ctx.db, body, coupon.id)
    Object.assign(coupon, {
      code: f.code,
      description: f.description,
      type: body.type,
      value: body.value,
      maxDiscount: body.type === 'PERCENT' && isNum(body.maxDiscount) ? body.maxDiscount : undefined,
      minOrderAmount: isNum(body.minOrderAmount) ? body.minOrderAmount : 0,
      startsAt: f.startsAt,
      expiresAt: f.expiresAt,
      usageLimit: isNum(body.usageLimit) ? body.usageLimit : undefined,
      perUserLimit: isNum(body.perUserLimit) ? body.perUserLimit : undefined,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : coupon.enabled,
      updatedAt: iso(),
    })
    return couponView(coupon)
  }),

  route('patch', '/admin/coupons/:id/enabled', 'admin', async (ctx) => {
    const coupon = findCoupon(ctx)
    const body = await ctx.body<{ enabled?: boolean }>()
    if (typeof body.enabled !== 'boolean') throw invalid({ field: 'enabled', message: 'must not be null' })
    coupon.enabled = body.enabled
    coupon.updatedAt = iso()
    return couponView(coupon)
  }),

  route('delete', '/admin/coupons/:id', 'admin', (ctx) => {
    const coupon = findCoupon(ctx)
    if (coupon.usedCount > 0 || ctx.db.orders.some((o) => o.order.couponCode === coupon.code)) {
      throw conflict('COUPON_IN_USE', 'This coupon has been used: disable it instead of deleting it.')
    }
    ctx.db.coupons = ctx.db.coupons.filter((c) => c.id !== coupon.id)
    return null
  }),
]

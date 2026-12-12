/**
 * Drives the mock API (the data behind `npm run dev:mock`) through the app's own *Api modules, exactly as the screens do.
 * It proves the seeded data is consistent, every area answers with the documented shape, the SUPER_ADMIN / ADMIN split holds
 * and the order, return and refund workflows end in the right states.
 */
import { authApi } from '../api/auth'
import { configureSession, refreshSession } from '../api/client'
import { bannersApi } from '../features/banners/api'
import { categoriesApi } from '../features/categories/api'
import { collectionsApi } from '../features/collections/api'
import { couponsApi } from '../features/coupons/api'
import { customersApi } from '../features/customers/api'
import { dashboardApi } from '../features/dashboard/api'
import { inventoryApi } from '../features/inventory/api'
import { mediaApi } from '../features/media/api'
import { menusApi } from '../features/menus/api'
import { newsletterApi } from '../features/newsletter/api'
import { ordersApi } from '../features/orders/api'
import { pagesApi } from '../features/pages/api'
import { productsApi } from '../features/products/api'
import { refundsApi } from '../features/refunds/api'
import { returnsApi } from '../features/returns/api'
import { reviewsApi } from '../features/reviews/api'
import { sectionsApi } from '../features/sections/api'
import { settingsApi } from '../features/settings/api'
import { colorsApi, sizesApi } from '../features/sizes-colors/api'
import { testimonialsApi } from '../features/testimonials/api'
import { themeApi } from '../features/theme/api'
import { usersApi } from '../features/users/api'
import { server } from '../test/server'
import { getDb, resetDb } from './db'
import { mockHandlers } from './handlers'
import { setMockLatency } from './mockHttp'

const SUPER = { email: 'superadmin@maandhaga.demo', password: 'Demo@12345' }
const ADMIN = { email: 'admin@maandhaga.demo', password: 'Demo@12345' }

let token: string | null = null
configureSession({ getToken: () => token, onRefreshed: () => undefined, onSessionExpired: () => undefined })

async function signIn(who: { email: string; password: string }) {
  const auth = await authApi.login(who.email, who.password)
  token = auth.accessToken
  return auth
}

beforeEach(() => {
  setMockLatency(0)
  resetDb()
  token = null
  server.use(...mockHandlers)
})

describe('seed data', () => {
  it('is internally consistent: order totals, ledger, refunds, dates', () => {
    const db = getDb()
    expect(db.products).toHaveLength(24)
    expect(db.categories.filter((c) => !c.parentId)).toHaveLength(8)
    expect(db.orders.length).toBeGreaterThanOrEqual(45)
    const now = Date.now() + 60_000
    for (const { order } of db.orders) {
      const lines = order.items.reduce((s, i) => s + i.lineTotal, 0)
      expect(order.subtotal).toBeCloseTo(lines, 2)
      expect(order.total).toBeCloseTo(order.subtotal - order.discount + order.shipping + order.codFee, 2)
      expect(order.shipping).toBe(order.subtotal - order.discount >= 1999 ? 0 : 99)
      expect(order.itemCount).toBe(order.items.reduce((s, i) => s + i.quantity, 0))
      expect(Date.parse(order.placedAt)).toBeLessThanOrEqual(now)
    }
    for (const product of db.products) {
      for (const v of product.variants) {
        const ledger = db.movements.filter((m) => m.variantId === v.id).reduce((s, m) => s + (m.type === 'COMMIT' ? -m.quantity : m.quantity), 0)
        expect(ledger).toBe(v.onHand)
        expect(v.available).toBe(v.onHand - v.reserved)
        expect(v.onHand).toBeGreaterThanOrEqual(0)
      }
    }
    for (const status of ['PLACED', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED']) {
      expect(db.orders.some((o) => o.order.status === status), status).toBe(true)
    }
    for (const status of ['REQUESTED', 'APPROVED', 'PICKED_UP', 'RECEIVED', 'REJECTED', 'CLOSED']) {
      expect(db.returns.some((r) => r.status === status), `return ${status}`).toBe(true)
    }
    for (const status of ['REQUESTED', 'PROCESSING', 'REFUNDED']) {
      expect(db.refunds.some((r) => r.status === status), `refund ${status}`).toBe(true)
    }
  })
})

describe('authentication and roles', () => {
  it('rejects wrong passwords and blocked accounts with the documented codes', async () => {
    await expect(authApi.login(SUPER.email, 'nope')).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' })
    await expect(authApi.login('simran.kaur@example.com', 'Demo@12345')).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_BLOCKED' })
    const auth = await authApi.login('demo@maandhaga.test', 'Demo@12345')
    expect(auth.user.roles).toEqual(['CUSTOMER'])
  })

  it('answers 401 without a token and 403 for ADMIN on SUPER_ADMIN areas', async () => {
    await expect(productsApi.list({ page: 0, size: 5 })).rejects.toMatchObject({ status: 401 })
    const auth = await signIn(ADMIN)
    expect(auth.user.roles).toEqual(['ADMIN'])
    expect((await productsApi.list({ page: 0, size: 5 })).items).toHaveLength(5)
    await expect(bannersApi.list('HERO')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' })
    await expect(settingsApi.get()).rejects.toMatchObject({ status: 403 })
    await expect(usersApi.list({})).rejects.toMatchObject({ status: 403 })
    await expect(themeApi.get()).rejects.toMatchObject({ status: 403 })
    await signIn(SUPER)
    expect((await bannersApi.list('HERO')).length).toBeGreaterThan(0)
    expect((await usersApi.list({})).totalItems).toBeGreaterThan(10)
  })

  it('protects users: no self changes, last super admin, duplicate e-mail', async () => {
    const auth = await signIn(SUPER)
    await expect(usersApi.changeRole(auth.user.id, 'ADMIN')).rejects.toMatchObject({ code: 'CANNOT_MODIFY_OWN_ACCOUNT' })
    await expect(usersApi.create({ name: 'Dup', email: ADMIN.email, password: 'Fresh1Passw0rd' })).rejects.toMatchObject({ status: 409, code: 'EMAIL_ALREADY_REGISTERED' })
    const made = await usersApi.create({ name: 'New Admin', email: 'new.admin@maandhaga.demo', password: 'Fresh1Passw0rd' })
    expect(made.roles).toEqual(['ADMIN'])
    await usersApi.changeStatus(made.id, 'BLOCKED')
    await expect(authApi.login('new.admin@maandhaga.demo', 'Fresh1Passw0rd')).rejects.toMatchObject({ code: 'ACCOUNT_BLOCKED' })
  })
})

describe('session restore', () => {
  it('restores the signed-in user through /auth/refresh until logout', async () => {
    const auth = await signIn(ADMIN)
    token = null
    const restored = await refreshSession()
    expect(restored.user.id).toBe(auth.user.id)
    expect(restored.accessToken).toMatch(/^mock-access\.\d+\./)
    await authApi.logout()
    await expect(refreshSession()).rejects.toMatchObject({ status: 401, code: 'INVALID_REFRESH_TOKEN' })
  })
})

describe('every area answers with data', () => {
  it('lists catalogue, orders, customers and operations', async () => {
    await signIn(SUPER)
    expect((await categoriesApi.list()).length).toBe(10)
    expect((await sizesApi.list()).length).toBe(8)
    expect((await colorsApi.list()).length).toBeGreaterThanOrEqual(15)
    const products = await productsApi.list({ page: 0, size: 100 })
    expect(products.totalItems).toBe(24)
    expect(products.items.some((p) => p.status === 'DRAFT')).toBe(true)
    const detail = await productsApi.get(products.items[0].id)
    expect(detail.variants.length).toBeGreaterThan(0)
    expect((await productsApi.list({ q: 'saree', page: 0, size: 50 })).items.every((p) => /saree/i.test(`${p.name} ${p.slug} ${p.skuBase}`))).toBe(true)
    expect((await inventoryApi.list({ page: 0, size: 50 })).totalItems).toBeGreaterThan(100)
    expect((await inventoryApi.list({ lowStock: true, page: 0, size: 50 })).items.every((r) => r.lowStock)).toBe(true)
    expect((await mediaApi.list(0, 24)).items).toHaveLength(24)
    expect((await ordersApi.list({ page: 0, size: 20 })).totalItems).toBeGreaterThan(40)
    expect((await returnsApi.list({ page: 0, size: 20 })).totalItems).toBeGreaterThanOrEqual(8)
    expect((await refundsApi.list({ page: 0, size: 20 })).totalItems).toBeGreaterThanOrEqual(3)
    const customers = await customersApi.list({ page: 0, size: 20, sort: 'lastLoginAt,asc' })
    expect(customers.totalItems).toBe(14)
    const buyer = customers.items.find((c) => c.orderCount > 0)!
    expect((await customersApi.get(buyer.id)).addresses.length).toBeGreaterThan(0)
    expect((await customersApi.orders(buyer.id, { page: 0, size: 10 })).totalItems).toBe(buyer.orderCount)
    expect((await couponsApi.list({ page: 0, size: 20 })).items.map((c) => c.status)).toEqual(expect.arrayContaining(['ACTIVE', 'DISABLED', 'SCHEDULED', 'EXPIRED', 'EXHAUSTED']))
    expect((await reviewsApi.list({ status: 'PENDING', page: 0, size: 20 })).items.length).toBeGreaterThan(0)
    expect((await newsletterApi.list({ page: 0, size: 20 })).totalItems).toBeGreaterThan(20)
    expect((await sectionsApi.list()).map((s) => s.sectionKey)).toHaveLength(7)
    expect((await collectionsApi.list()).length).toBe(3)
    expect((await testimonialsApi.list()).length).toBe(7)
    expect((await pagesApi.list()).map((p) => p.slug)).toEqual(expect.arrayContaining(['shipping-policy', 'return-policy', 'privacy-policy', 'terms', 'about', 'contact']))
    expect((await menusApi.list('HEADER')).length).toBeGreaterThan(3)
    const settings = await settingsApi.get()
    expect(settings.groups.map((g) => g.group)).toEqual(expect.arrayContaining(['shipping', 'cod', 'payments', 'returns', 'cancellation', 'tax', 'checkout', 'inventory', 'brand', 'announcement', 'contact', 'social', 'seo', 'newsletter']))
    expect((await themeApi.get()).contrast.passesAA).toBe(true)
    expect((await themeApi.siteConfig()).brand?.name).toBe('MAANDHAGA')
  })

  it('keeps the dashboard figures reconciled', async () => {
    await signIn(ADMIN)
    const summary = await dashboardApi.summary()
    const week = await dashboardApi.sales('7d')
    const month = await dashboardApi.sales('30d')
    const year = await dashboardApi.sales('12m')
    expect(week.points).toHaveLength(7)
    expect(month.points).toHaveLength(30)
    expect(year.points).toHaveLength(12)
    expect(week.points[6].revenue).toBeCloseTo(summary.todayRevenue, 2)
    expect(week.points.reduce((s, p) => s + p.revenue, 0)).toBeCloseTo(week.totalRevenue, 2)
    expect(month.totalRevenue).toBeGreaterThan(week.totalRevenue)
    expect(year.totalRevenue).toBeLessThanOrEqual(summary.totalRevenue + 0.01)
    expect(week.topProducts.length).toBeGreaterThan(0)
    expect(Object.values(summary.ordersByStatus).reduce((s, n) => s + (n ?? 0), 0)).toBe(summary.totalOrders)
    expect((await dashboardApi.recentOrders(5)).map((o) => o.orderNumber)).toHaveLength(5)
    await expect(dashboardApi.sales('1y' as '7d')).rejects.toMatchObject({ code: 'INVALID_RANGE' })
  })
})

describe('order workflow', () => {
  it('runs a COD order from placed to delivered and refuses illegal moves', async () => {
    await signIn(ADMIN)
    const list = await ordersApi.list({ status: 'PLACED', page: 0, size: 5 })
    const row = list.items[0]
    let detail = await ordersApi.get(row.id)
    expect(detail.allowedNextStatuses).toEqual(['CONFIRMED', 'CANCELLED'])
    await expect(ordersApi.setStatus(row.id, 'DELIVERED')).rejects.toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' })
    await expect(ordersApi.setStatus(row.id, 'SHIPPED')).rejects.toMatchObject({ code: 'SHIPMENT_REQUIRED' })
    await expect(ordersApi.setStatus(row.id, 'REFUNDED')).rejects.toMatchObject({ code: 'STATUS_NOT_SETTABLE' })
    await expect(ordersApi.cancel(row.id, '')).rejects.toMatchObject({ status: 400 })

    detail = await ordersApi.confirmCod(row.id, 'Confirmed by phone')
    expect(detail.order.status).toBe('CONFIRMED')
    expect(detail.order.confirmedAt).toBeTruthy()
    await expect(ordersApi.confirmCod(row.id)).rejects.toMatchObject({ code: 'INVALID_STATUS_TRANSITION' })
    detail = await ordersApi.setStatus(row.id, 'PROCESSING', 'Packing now')
    expect(detail.allowedNextStatuses).toEqual(['SHIPPED', 'CANCELLED'])
    detail = await ordersApi.addShipment(row.id, { courier: 'Delhivery', trackingNumber: 'DL998877', trackingUrl: 'https://track.example/DL998877' })
    expect(detail.order.status).toBe('SHIPPED')
    expect(detail.shipments[0]).toMatchObject({ courier: 'Delhivery', trackingNumber: 'DL998877', status: 'SHIPPED' })
    detail = await ordersApi.setStatus(row.id, 'OUT_FOR_DELIVERY')
    detail = await ordersApi.setStatus(row.id, 'DELIVERED')
    expect(detail.order.status).toBe('DELIVERED')
    expect(detail.order.paymentStatus).toBe('COD_COLLECTED')
    expect(detail.payment?.status).toBe('COD_COLLECTED')
    expect(detail.order.deliveredAt).toBeTruthy()
    expect(detail.shipments[0].status).toBe('DELIVERED')
    expect(detail.history.map((h) => h.toStatus)).toEqual(['PLACED', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'])
    expect(detail.allowedNextStatuses).toEqual([])
  })

  it('cancelling puts the stock back and gives the coupon use back', async () => {
    await signIn(ADMIN)
    const db = getDb()
    const rec = db.orders.find((o) => o.order.status === 'PLACED' && o.order.couponCode)!
    const item = rec.order.items[0]
    const before = db.products.flatMap((p) => p.variants).find((v) => v.id === item.variantId)!.onHand
    const coupon = db.coupons.find((c) => c.code === rec.order.couponCode)!
    const used = coupon.usedCount
    const detail = await ordersApi.cancel(rec.id, 'Out of fabric')
    expect(detail.order).toMatchObject({ status: 'CANCELLED', cancelReason: 'Out of fabric' })
    expect(db.products.flatMap((p) => p.variants).find((v) => v.id === item.variantId)!.onHand).toBe(before + item.quantity)
    expect(coupon.usedCount).toBe(used - 1)
    const movements = await inventoryApi.movements(item.variantId as number, 0, 50)
    expect(movements.items[0]).toMatchObject({ type: 'RESTOCK', reference: rec.order.orderNumber })
    await expect(ordersApi.cancel(rec.id, 'again')).rejects.toMatchObject({ code: 'INVALID_STATUS_TRANSITION' })
  })

  it('filters orders by status, text and date range', async () => {
    await signIn(ADMIN)
    const delivered = await ordersApi.list({ status: 'DELIVERED', page: 0, size: 100 })
    expect(delivered.items.every((o) => o.status === 'DELIVERED')).toBe(true)
    const first = delivered.items[0]
    expect((await ordersApi.list({ q: first.orderNumber.slice(3, 12), page: 0, size: 20 })).items.map((o) => o.id)).toContain(first.id)
    await expect(ordersApi.list({ from: '2026-12-10', to: '2026-12-01', page: 0, size: 20 })).rejects.toMatchObject({ code: 'INVALID_DATE_RANGE' })
  })
})

describe('returns and refunds', () => {
  it('walks a return to a refunded order', async () => {
    await signIn(ADMIN)
    const requested = (await returnsApi.list({ status: 'REQUESTED', page: 0, size: 20 })).items.find((r) => r.type === 'RETURN')!
    expect(requested.allowedActions).toEqual(['APPROVE', 'REJECT'])
    await expect(returnsApi.act(requested.id, { action: 'REJECT' })).rejects.toMatchObject({ code: 'REASON_REQUIRED' })
    await expect(returnsApi.act(requested.id, { action: 'CLOSE' })).rejects.toMatchObject({ code: 'INVALID_RETURN_TRANSITION' })
    await expect(refundsApi.create({ returnId: requested.id })).rejects.toMatchObject({ code: 'RETURN_NOT_RECEIVED' })

    let ret = await returnsApi.act(requested.id, { action: 'APPROVE', note: 'Approved' })
    expect(ret.status).toBe('APPROVED')
    ret = await returnsApi.act(requested.id, { action: 'MARK_PICKED_UP' })
    ret = await returnsApi.act(requested.id, { action: 'MARK_RECEIVED', restock: true, note: 'Good condition' })
    expect(ret).toMatchObject({ status: 'RECEIVED', restockedQuantity: requested.quantity, orderStatus: 'RETURNED' })

    const refund = await refundsApi.create({ returnId: requested.id, reason: 'Return received' })
    expect(refund).toMatchObject({ status: 'REQUESTED', offline: true, paymentProvider: 'COD', allowedStatuses: ['APPROVED', 'FAILED'] })
    expect(refund.amount).toBeGreaterThan(0)
    expect(refund.amount).toBeLessThanOrEqual(refund.paymentAmount)
    await expect(refundsApi.create({ returnId: requested.id })).rejects.toMatchObject({ status: 409, code: 'REFUND_ALREADY_EXISTS' })
    await expect(refundsApi.update(refund.id, { status: 'REFUNDED' })).rejects.toMatchObject({ code: 'INVALID_REFUND_TRANSITION' })
    await expect(refundsApi.update(refund.id, { status: 'FAILED' })).rejects.toMatchObject({ code: 'REASON_REQUIRED' })
    await refundsApi.update(refund.id, { status: 'APPROVED' })
    await refundsApi.update(refund.id, { status: 'PROCESSING' })
    await expect(refundsApi.update(refund.id, { status: 'REFUNDED', providerRefundId: 'rfnd_1' })).rejects.toMatchObject({ code: 'PROVIDER_REFUND_ID_NOT_ALLOWED' })
    const done = await refundsApi.update(refund.id, { status: 'REFUNDED', note: 'Paid by bank transfer' })
    expect(done.status).toBe('REFUNDED')
    expect(done.processedAt).toBeTruthy()
    expect(done.allowedStatuses).toEqual([])
    const order = await ordersApi.get(requested.orderId)
    expect(order.order.status).toBe('REFUNDED')
    expect(['REFUNDED', 'PARTIALLY_REFUNDED']).toContain(order.order.paymentStatus)
  })

  it('an exchange never creates a refund and the order returns to delivered when a request is rejected', async () => {
    await signIn(ADMIN)
    const exchange = (await returnsApi.list({ status: 'REQUESTED', page: 0, size: 20 })).items.find((r) => r.type === 'EXCHANGE')!
    await returnsApi.act(exchange.id, { action: 'APPROVE' })
    await returnsApi.act(exchange.id, { action: 'MARK_RECEIVED' })
    await expect(refundsApi.create({ returnId: exchange.id })).rejects.toMatchObject({ code: 'REFUND_NOT_APPLICABLE' })
    expect((await ordersApi.get(exchange.orderId)).order.status).toBe('DELIVERED')
    await expect(refundsApi.create({})).rejects.toMatchObject({ status: 400, code: 'REFUND_TARGET_REQUIRED' })
  })
})

describe('catalogue and inventory', () => {
  it('adjusts stock with a ledger row and refuses to go below the reserved quantity', async () => {
    await signIn(ADMIN)
    const row = (await inventoryApi.list({ q: 'MD-KUR', page: 0, size: 5 })).items[0]
    const next = await inventoryApi.adjust(row.variantId, -2, 'Damaged in storage')
    expect(next.onHand).toBe(row.onHand - 2)
    expect(next.available).toBe(row.available - 2)
    const movements = await inventoryApi.movements(row.variantId, 0, 10)
    expect(movements.items[0]).toMatchObject({ type: 'ADJUST', quantity: -2, note: 'Damaged in storage' })
    await expect(inventoryApi.adjust(row.variantId, -100000, 'Too much')).rejects.toMatchObject({ status: 422, code: 'INSUFFICIENT_STOCK' })
    await expect(inventoryApi.adjust(row.variantId, 0, 'Nothing')).rejects.toMatchObject({ code: 'INVALID_DELTA' })
    await expect(inventoryApi.adjust(row.variantId, 1, '  ')).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })
  })

  it('creates, edits, archives and deletes products with the documented rules', async () => {
    await signIn(ADMIN)
    const sizes = await sizesApi.list()
    const colors = await colorsApi.list()
    const input = {
      name: 'Test Anarkali',
      description: 'A test product',
      categoryId: 1,
      mrp: 2000,
      salePrice: 1500,
      status: 'ACTIVE' as const,
      featured: false,
      festive: false,
      newArrival: true,
      variants: [{ sizeId: sizes[0].id, colorId: colors[0].id, initialStock: 7 }],
    }
    await expect(productsApi.create({ ...input, salePrice: 2500 })).rejects.toMatchObject({ code: 'INVALID_PRICE' })
    await expect(productsApi.create({ ...input, variants: [] })).rejects.toMatchObject({ status: 422, code: 'PRODUCT_NEEDS_VARIANT' })
    await expect(productsApi.create({ ...input, name: ' ' })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' })
    const made = await productsApi.create(input)
    expect(made).toMatchObject({ slug: 'test-anarkali', discountPct: 25, categoryName: 'Kurtis', version: 0 })
    expect(made.variants[0]).toMatchObject({ onHand: 7, available: 7, active: true })
    expect(made.skuBase).toMatch(/^MD-KUR-/)
    expect((await inventoryApi.movements(made.variants[0].id, 0, 5)).items[0]).toMatchObject({ type: 'ADJUST', note: 'Initial stock', quantity: 7 })
    expect((await productsApi.create({ ...input, variants: [{ sizeId: sizes[1].id, colorId: colors[1].id }] })).slug).toBe('test-anarkali-2')

    const updated = await productsApi.update(made.id, { ...input, name: 'Test Anarkali Deluxe', version: made.version })
    expect(updated.version).toBe(1)
    await expect(productsApi.update(made.id, { ...input, version: 0 })).rejects.toMatchObject({ status: 409, code: 'STALE_PRODUCT' })
    const added = await productsApi.addVariant(made.id, { sizeId: sizes[2].id, colorId: colors[0].id, initialStock: 3 })
    expect(added.variants).toHaveLength(2)
    await expect(productsApi.addVariant(made.id, { sizeId: sizes[2].id, colorId: colors[0].id })).rejects.toMatchObject({ status: 409, code: 'VARIANT_EXISTS' })
    const off = await productsApi.deactivateVariant(made.id, added.variants[1].id)
    expect(off.variants[1].active).toBe(false)

    expect(await productsApi.remove(made.id)).toEqual({ id: made.id, deleted: true, archived: false })
    await expect(productsApi.get(made.id)).rejects.toMatchObject({ status: 404, code: 'PRODUCT_NOT_FOUND' })
    const ordered = getDb().orders[0].order.items[0].productId as number
    expect(await productsApi.remove(ordered)).toEqual({ id: ordered, deleted: false, archived: true })
    expect((await productsApi.get(ordered)).status).toBe('ARCHIVED')
  })

  it('image and variant edits do not make the edit form stale', async () => {
    await signIn(ADMIN)
    const product = await productsApi.get(1)
    const asset = (await mediaApi.list(0, 5)).items[0]
    await productsApi.attachImage(1, asset.id, { altText: 'extra view' })
    const withVariant = await productsApi.addVariant(1, { sizeId: 1, colorId: 4, initialStock: 2 })
    expect(withVariant.images).toHaveLength(product.images.length + 1)
    expect(withVariant.version).toBe(product.version)
    const saved = await productsApi.update(1, { name: product.name, categoryId: product.categoryId, mrp: product.mrp, salePrice: product.salePrice - 10, status: 'ACTIVE', featured: product.featured, festive: product.festive, newArrival: product.newArrival, version: product.version })
    expect(saved.version).toBe(product.version + 1)
    expect(saved.salePrice).toBe(product.salePrice - 10)
  })

  it('guards categories, sizes and colours', async () => {
    await signIn(ADMIN)
    await expect(categoriesApi.remove(1)).rejects.toMatchObject({ status: 409, code: 'CATEGORY_IN_USE' })
    const dup = await categoriesApi.create({ name: 'Dupattas', active: true, showOnHome: false })
    expect(dup.slug).toBe('dupattas')
    await expect(categoriesApi.create({ name: 'Dupattas', slug: 'dupattas', active: true, showOnHome: false })).rejects.toMatchObject({ status: 409, code: 'SLUG_TAKEN' })
    await expect(categoriesApi.update(1, { name: 'Kurtis', parentId: 9, active: true, showOnHome: true })).rejects.toMatchObject({ code: 'INVALID_PARENT' })
    await categoriesApi.remove(dup.id)
    await expect(sizesApi.create({ label: 'xl' })).rejects.toMatchObject({ status: 409, code: 'SIZE_EXISTS' })
    await expect(sizesApi.remove(3)).rejects.toMatchObject({ code: 'SIZE_IN_USE' })
    await expect(colorsApi.create({ name: 'Rose', hexCode: '#E8A0B4' })).rejects.toMatchObject({ code: 'COLOR_EXISTS' })
    await expect(colorsApi.create({ name: 'Plum', hexCode: 'purple' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })
    expect((await colorsApi.create({ name: 'Plum', hexCode: '#8e4585' })).hexCode).toBe('#8E4585')
  })

  it('refuses to delete media that is still in use', async () => {
    await signIn(ADMIN)
    const assets = (await mediaApi.list(0, 100)).items
    await expect(mediaApi.remove(assets[0].id)).rejects.toMatchObject({ status: 409, code: 'MEDIA_IN_USE' })
  })
})

describe('coupons, reviews, newsletter and customers', () => {
  it('validates coupons and protects used ones', async () => {
    await signIn(ADMIN)
    const base = { code: 'save11', description: 'x', type: 'PERCENT' as const, value: 11, maxDiscount: 100, minOrderAmount: 500, startsAt: null, expiresAt: null, usageLimit: 5, perUserLimit: 1, enabled: true }
    const made = await couponsApi.create(base)
    expect(made).toMatchObject({ code: 'SAVE11', status: 'ACTIVE', usedCount: 0 })
    await expect(couponsApi.create(base)).rejects.toMatchObject({ status: 409, code: 'COUPON_CODE_EXISTS' })
    await expect(couponsApi.create({ ...base, code: 'BIG150', value: 150 })).rejects.toMatchObject({ code: 'INVALID_COUPON_VALUE' })
    await expect(couponsApi.create({ ...base, code: 'BADDATES', startsAt: '2027-01-02T00:00:00Z', expiresAt: '2027-01-01T00:00:00Z' })).rejects.toMatchObject({ code: 'INVALID_COUPON_DATES' })
    expect((await couponsApi.setEnabled(made.id, false)).status).toBe('DISABLED')
    await couponsApi.remove(made.id)
    const used = (await couponsApi.list({ q: 'SAVE10', page: 0, size: 5 })).items[0]
    await expect(couponsApi.remove(used.id)).rejects.toMatchObject({ status: 409, code: 'COUPON_IN_USE' })
  })

  it('moderates reviews and recomputes the product rating', async () => {
    await signIn(ADMIN)
    const pending = (await reviewsApi.list({ status: 'PENDING', page: 0, size: 50 })).items
    const review = pending[0]
    const before = (await productsApi.get(review.product.id)).reviewCount
    const approved = await reviewsApi.moderate(review.id, 'APPROVED')
    expect(approved.status).toBe('APPROVED')
    const product = await productsApi.get(review.product.id)
    expect(product.reviewCount).toBe(before + 1)
    expect(product.avgRating).toBeGreaterThan(0)
    await expect(reviewsApi.moderate(review.id, 'PENDING' as 'APPROVED')).rejects.toMatchObject({ code: 'INVALID_REVIEW_STATUS' })
    await reviewsApi.remove(review.id)
    expect((await productsApi.get(review.product.id)).reviewCount).toBe(before)
  })

  it('exports the newsletter as CSV and filters by status', async () => {
    await signIn(ADMIN)
    const file = await newsletterApi.exportCsv({ status: 'SUBSCRIBED' })
    expect(file.filename).toMatch(/^newsletter-subscribers-\d{4}-\d{2}-\d{2}\.csv$/)
    const text = await file.blob.text()
    expect(text.split('\r\n')[0]).toBe('email,status,subscribed_at,unsubscribed_at')
    expect(text).not.toContain('UNSUBSCRIBED')
    const all = (await newsletterApi.list({ page: 0, size: 100 })).items
    expect(text.trim().split('\r\n').length - 1).toBe(all.filter((s) => s.status === 'SUBSCRIBED').length)
  })

  it('blocks customers but never staff', async () => {
    const auth = await signIn(ADMIN)
    const customer = (await customersApi.list({ status: 'ACTIVE', page: 0, size: 5 })).items[0]
    expect((await customersApi.setStatus(customer.id, 'BLOCKED')).status).toBe('BLOCKED')
    await expect(authApi.login(customer.email, 'Demo@12345')).rejects.toMatchObject({ code: 'ACCOUNT_BLOCKED' })
    await expect(customersApi.setStatus(1, 'BLOCKED')).rejects.toMatchObject({ code: 'CANNOT_MODIFY_SUPER_ADMIN' })
    await expect(customersApi.setStatus(3, 'BLOCKED')).rejects.toMatchObject({ code: 'NOT_A_CUSTOMER' })
    await expect(customersApi.setStatus(auth.user.id, 'BLOCKED')).rejects.toMatchObject({ code: 'CANNOT_MODIFY_OWN_ACCOUNT' })
    await expect(customersApi.get(1)).rejects.toMatchObject({ status: 404, code: 'CUSTOMER_NOT_FOUND' })
  })
})

describe('content management (super admin)', () => {
  it('saves settings all-or-nothing and reflects them in the site config', async () => {
    await signIn(SUPER)
    await expect(settingsApi.update({ 'cod.fee': 59, 'shipping.flatRate': -5 })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: [{ field: 'shipping.flatRate' }] })
    expect((await themeApi.siteConfig()) as unknown as { business: { cod: { fee: number } } }).toMatchObject({ business: { cod: { fee: 49 } } })
    const view = await settingsApi.update({ 'cod.fee': 59, 'brand.tagline': 'Woven with care', 'cancellation.customerAllowedUntil': 'CONFIRMED' })
    const fee = view.groups.flatMap((g) => g.settings).find((s) => s.key === 'cod.fee')
    expect(fee?.value).toBe(59)
    const site = (await themeApi.siteConfig()) as unknown as { brand: { tagline: string }; business: { cod: { fee: number } } }
    expect(site.brand.tagline).toBe('Woven with care')
    expect(site.business.cod.fee).toBe(59)
    await expect(settingsApi.update({ 'no.such.key': 1 })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })
  })

  it('updates the theme with contrast ratios', async () => {
    await signIn(SUPER)
    const pale = { white: '#FFFFFF', beige: '#F5F0E8', nude: '#D8C3B0', charcoal: '#cccccc', muted: '#777777' }
    const theme = await themeApi.update(pale)
    expect(theme.colors.charcoal).toBe('#CCCCCC')
    expect(theme.contrast.passesAA).toBe(false)
    await expect(themeApi.update({ ...pale, beige: 'beige' })).rejects.toMatchObject({ fieldErrors: [{ field: 'beige' }] })
  })

  it('manages banners, sections, collections, testimonials, pages and menus', async () => {
    await signIn(SUPER)
    const heroes = await bannersApi.list('HERO')
    const live = heroes.filter((b) => b.live)
    expect(heroes.length).toBeGreaterThan(live.length)
    const reordered = await bannersApi.reorder('HERO', [...heroes].reverse().map((b) => b.id))
    expect(reordered.map((b) => b.id)).toEqual([...heroes].reverse().map((b) => b.id))
    await expect(bannersApi.reorder('HERO', [heroes[0].id])).rejects.toMatchObject({ fieldErrors: [{ field: 'ids' }] })
    await expect(bannersApi.create({ placement: 'HERO', title: null, subtitle: null, cta1Label: null, cta1Url: 'javascript:alert(1)', cta2Label: null, cta2Url: null, imageUrl: '/placeholders/hero-1.svg', mobileImageUrl: null, textPosition: 'LEFT', active: true, startsAt: null, endsAt: null })).rejects.toMatchObject({ fieldErrors: [{ field: 'cta1Url' }] })

    const sections = await sectionsApi.list()
    const bad = await sectionsApi.update(sections[1].id, { title: 'New Arrivals', subtitle: '', visible: true, sortOrder: null, config: { limit: 99 } }).catch((e) => e)
    expect(bad).toMatchObject({ status: 400, fieldErrors: [{ field: 'config' }] })
    expect((await sectionsApi.update(sections[1].id, { title: 'New Arrivals', subtitle: '', visible: false, sortOrder: null, config: { limit: 12 } })).visible).toBe(false)

    const collection = await collectionsApi.create({ name: 'Monsoon Edit', slug: null, description: null, imageUrl: null, active: true })
    expect(collection.slug).toBe('monsoon-edit')
    await expect(collectionsApi.create({ name: 'Other', slug: 'monsoon-edit', description: null, imageUrl: null, active: true })).rejects.toMatchObject({ code: 'SLUG_TAKEN' })
    expect((await collectionsApi.setProducts(collection.id, [3, 1, 2])).map((p) => p.productId)).toEqual([3, 1, 2])
    await expect(collectionsApi.setProducts(collection.id, [1, 1])).rejects.toMatchObject({ status: 400 })
    await expect(collectionsApi.setProducts(collection.id, [9999])).rejects.toMatchObject({ status: 404 })

    const testimonial = await testimonialsApi.create({ customerName: 'Rani', location: 'Surat', quote: 'Lovely', rating: 5, avatarUrl: null, active: true })
    await expect(testimonialsApi.create({ customerName: 'Rani', location: null, quote: 'x', rating: 9, avatarUrl: null, active: true })).rejects.toMatchObject({ fieldErrors: [{ field: 'rating' }] })
    await testimonialsApi.remove(testimonial.id)

    const page = await pagesApi.create({ slug: 'faq', title: 'FAQ', bodyHtml: '<p>Hi</p><script>alert(1)</script>', seoTitle: null, seoDescription: null, published: true })
    expect(page.bodyHtml).toBe('<p>Hi</p>')
    await expect(pagesApi.create({ slug: 'faq', title: 'Again', bodyHtml: '', seoTitle: null, seoDescription: null, published: true })).rejects.toMatchObject({ status: 409, code: 'SLUG_TAKEN' })

    const header = await menusApi.list('HEADER')
    const item = await menusApi.create({ menu: 'HEADER', label: 'Sale', url: '/shop?sort=price_asc', active: true, openInNewTab: false })
    expect(item.sortOrder).toBeGreaterThan(header[header.length - 1].sortOrder)
    await expect(menusApi.create({ menu: 'HEADER', label: 'Bad', url: 'javascript:alert(1)', active: true, openInNewTab: false })).rejects.toMatchObject({ fieldErrors: [{ field: 'url' }] })
    expect((await menusApi.reorder('HEADER', [item.id, ...header.map((m) => m.id)])).at(0)?.id).toBe(item.id)
  })
})

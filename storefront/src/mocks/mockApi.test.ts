import { resetDb, getDb } from './db'
import { mockHandlers } from './handlers'
import { setMockLatency } from './mockHttp'
import { DEMO_EMAIL, DEMO_PASSWORD } from './seed'
import { server } from '../test/server'

interface Envelope {
  success: boolean
  // The response shape differs per endpoint; the tests assert the fields they care about.
  data: any
  error: { code: string; message: string; fieldErrors: { field: string; message: string }[] } | null
}

let token: string | null = null

async function api(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: Envelope }> {
  const res = await fetch(new URL(`/api/v1${path}`, window.location.href), {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as Envelope }
}

async function signIn() {
  const r = await api('POST', '/auth/login', { email: DEMO_EMAIL, password: DEMO_PASSWORD })
  token = r.body.data.accessToken
  return r
}

const SLUG = 'jaipur-block-print-cotton-kurti'

async function firstVariant(slug: string) {
  const { body } = await api('GET', `/products/${slug}`)
  return body.data.variants.find((v: { inStock: boolean }) => v.inStock)
}

beforeEach(() => {
  setMockLatency(0)
  resetDb()
  token = null
  server.use(...mockHandlers)
})

describe('mock API: catalogue and content', () => {
  it('serves 24 products over the 8 categories with the real envelope', async () => {
    const cats = await api('GET', '/categories')
    expect(cats.body.success).toBe(true)
    expect(cats.body.error).toBeNull()
    expect(cats.body.data).toHaveLength(8)
    const all = await api('GET', '/products?limit=100')
    expect(all.body.data.totalItems).toBe(24)
    expect(all.body.data.items[0]).toMatchObject({ slug: expect.any(String), price: expect.any(Number), imageUrl: expect.stringMatching(/^\/placeholders\//) })
  })

  it('filters and sorts', async () => {
    const cheap = await api('GET', '/products?sort=price_asc&limit=100')
    const prices = cheap.body.data.items.map((p: { price: number }) => p.price)
    expect(prices).toEqual([...prices].sort((a: number, b: number) => a - b))
    const kurtis = await api('GET', '/products?category=kurtis&limit=100')
    expect(kurtis.body.data.items.length).toBeGreaterThan(0)
    expect(kurtis.body.data.items.every((p: { categorySlug: string }) => p.categorySlug === 'kurtis')).toBe(true)
  })

  it('answers home, site config and cms pages', async () => {
    const home = await api('GET', '/home')
    expect(home.body.data.heroBanners.length).toBeGreaterThan(0)
    expect(home.body.data.sections.map((s: { key: string }) => s.key)).toEqual(
      expect.arrayContaining(['categories', 'new_arrivals', 'best_sellers', 'collections', 'festive', 'testimonials', 'newsletter']),
    )
    expect((await api('GET', '/site/config')).body.data.brand.name).toBe('MAANDHAGA')
    expect((await api('GET', '/pages/return-policy')).status).toBe(200)
    const missing = await api('GET', '/pages/nope')
    expect(missing.status).toBe(404)
    expect(missing.body).toMatchObject({ success: false, data: null, error: { code: 'NOT_FOUND' } })
  })
})

describe('mock API: auth', () => {
  it('rejects guests on protected routes and bad credentials with error codes', async () => {
    const guest = await api('GET', '/cart')
    expect(guest.status).toBe(401)
    expect(guest.body.error?.code).toBe('UNAUTHORIZED')
    const bad = await api('POST', '/auth/login', { email: DEMO_EMAIL, password: 'wrong' })
    expect(bad.status).toBe(401)
    expect(bad.body.error?.code).toBe('INVALID_CREDENTIALS')
  })

  it('registers, rejects weak passwords and duplicate e-mails, refreshes from the cookie stand-in and logs out', async () => {
    const weak = await api('POST', '/auth/register', { name: 'Test', email: 'new@example.com', password: 'abc' })
    expect(weak.status).toBe(400)
    expect(weak.body.error?.fieldErrors[0].field).toBe('password')
    const ok = await api('POST', '/auth/register', { name: 'Test User', email: 'New@Example.com', password: 'Strong@123' })
    expect(ok.status).toBe(201)
    expect(ok.body.data.user.email).toBe('new@example.com')
    expect((await api('POST', '/auth/register', { name: 'Again', email: 'new@example.com', password: 'Strong@123' })).body.error?.code).toBe('EMAIL_ALREADY_REGISTERED')
    expect((await api('POST', '/auth/refresh')).status).toBe(200)
    await api('POST', '/auth/logout')
    expect((await api('POST', '/auth/refresh')).body.error?.code).toBe('INVALID_REFRESH_TOKEN')
  })
})

describe('mock API: cart, wishlist, addresses', () => {
  it('keeps server-side totals and applies the SAVE10 coupon', async () => {
    await signIn()
    const v = await firstVariant(SLUG)
    expect(v).toBeTruthy()
    const added = await api('POST', '/cart/items', { variantId: v.id, quantity: 2 })
    expect(added.status).toBe(200)
    expect(added.body.data.itemCount).toBe(2)
    expect(added.body.data.summary.subtotal).toBeCloseTo(v.price * 2, 2)
    const withCoupon = await api('POST', '/cart/coupon', { code: 'save10' })
    expect(withCoupon.body.data.summary.discount).toBeGreaterThan(0)
    expect(withCoupon.body.data.summary.coupon.code).toBe('SAVE10')
    expect((await api('POST', '/cart/coupon', { code: 'NOPE' })).body.error?.code).toMatch(/^COUPON_/)
    expect((await api('DELETE', '/cart/coupon')).body.data.summary.discount).toBe(0)
  })

  it('refuses more than the stock or the per-item maximum', async () => {
    await signIn()
    const v = await firstVariant(SLUG)
    const r = await api('POST', '/cart/items', { variantId: v.id, quantity: 500 })
    expect(r.status).toBe(422)
    expect(['INSUFFICIENT_STOCK', 'MAX_QUANTITY_EXCEEDED', 'OUT_OF_STOCK']).toContain(r.body.error?.code)
  })

  it('adds and removes wishlist items', async () => {
    await signIn()
    const before = (await api('GET', '/wishlist')).body.data.count
    const { body } = await api('GET', `/products/${SLUG}`)
    const added = await api('POST', '/wishlist/items', { productId: body.data.id })
    expect(added.body.data.count).toBe(before + 1)
    expect((await api('DELETE', `/wishlist/items/${body.data.id}`)).body.data.count).toBe(before)
  })

  it('validates and stores addresses', async () => {
    await signIn()
    const bad = await api('POST', '/me/addresses', { fullName: 'A', phone: '123', line1: 'x', city: 'c', state: 's', pincode: '12' })
    expect(bad.status).toBe(400)
    expect(bad.body.error?.code).toBe('VALIDATION_FAILED')
    const good = await api('POST', '/me/addresses', { fullName: 'Asha Iyer', phone: '9123456780', line1: '1 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001', type: 'OTHER' })
    expect(good.status).toBe(201)
    expect((await api('GET', '/me/addresses')).body.data.some((a: { id: number }) => a.id === good.body.data.id)).toBe(true)
  })
})

describe('mock API: COD checkout end to end', () => {
  it('places a COD order, decrements stock, clears the cart, replays idempotently and can be cancelled', async () => {
    await signIn()
    const v = await firstVariant(SLUG)
    const stockBefore = getDb().stock[v.id]
    await api('POST', '/cart/items', { variantId: v.id, quantity: 1 })
    const addresses = (await api('GET', '/me/addresses')).body.data
    const quote = await api('POST', '/checkout/quote', { addressId: addresses[0].id, paymentMethod: 'COD' })
    expect(quote.body.data.canPlaceOrder).toBe(true)
    expect(quote.body.data.codFee).toBe(49)

    const key = 'test-key-1'
    const placed = await api('POST', '/checkout', { addressId: addresses[0].id, paymentMethod: 'COD' }, { 'Idempotency-Key': key })
    expect(placed.status).toBe(201)
    const order = placed.body.data
    expect(order.orderNumber).toMatch(/^MD-\d{8}-\d{5}$/)
    expect(order.status).toBe('PLACED')
    expect(order.paymentStatus).toBe('COD_PENDING')
    expect(order.total).toBeCloseTo(quote.body.data.total, 2)
    expect(getDb().stock[v.id]).toBe(stockBefore - 1)
    expect((await api('GET', '/cart')).body.data.itemCount).toBe(0)

    const replay = await api('POST', '/checkout', { addressId: addresses[0].id, paymentMethod: 'COD' }, { 'Idempotency-Key': key })
    expect(replay.status).toBe(200)
    expect(replay.body.data.orderNumber).toBe(order.orderNumber)

    const list = await api('GET', '/orders')
    expect(list.body.data.items[0].orderNumber).toBe(order.orderNumber)
    expect((await api('GET', `/orders/${order.orderNumber}/tracking`)).status).toBe(200)

    const cancelled = await api('POST', `/orders/${order.orderNumber}/cancel`, { reason: 'Changed my mind' })
    expect(cancelled.body.data.status).toBe('CANCELLED')
    expect(getDb().stock[v.id]).toBe(stockBefore)
  })

  it('answers an empty cart and ONLINE payments with business error codes', async () => {
    await signIn()
    const addresses = (await api('GET', '/me/addresses')).body.data
    expect((await api('POST', '/checkout', { addressId: addresses[0].id, paymentMethod: 'COD' })).body.error?.code).toBe('CART_EMPTY')
    expect((await api('POST', '/checkout', { addressId: addresses[0].id, paymentMethod: 'ONLINE' })).body.error?.code).toBe('ONLINE_PAYMENTS_DISABLED')
  })

  it("does not show another customer's order (404)", async () => {
    await signIn()
    const mine = (await api('GET', '/orders')).body.data.items[0].orderNumber
    const reg = await api('POST', '/auth/register', { name: 'Other Person', email: 'other@example.com', password: 'Strong@123' })
    token = reg.body.data.accessToken
    expect((await api('GET', `/orders/${mine}`)).status).toBe(404)
  })
})

describe('mock API: returns on the seeded delivered order', () => {
  it('lists the seeded history and accepts a return request', async () => {
    await signIn()
    const orders = (await api('GET', '/orders')).body.data.items
    expect(orders.map((o: { status: string }) => o.status)).toEqual(expect.arrayContaining(['DELIVERED', 'SHIPPED', 'PLACED', 'CANCELLED']))
    const delivered = orders.find((o: { status: string }) => o.status === 'DELIVERED')
    const detail = (await api('GET', `/orders/${delivered.orderNumber}`)).body.data
    const created = await api('POST', `/orders/${delivered.orderNumber}/returns`, { orderItemId: detail.items[0].id, quantity: 1, reason: 'WRONG_SIZE', type: 'RETURN' })
    expect(created.status).toBe(201)
    expect(created.body.data.status).toBe('REQUESTED')
    expect((await api('GET', '/returns')).body.data.items.length).toBeGreaterThanOrEqual(2)
  })
})

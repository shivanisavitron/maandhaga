/**
 * msw handlers of the storefront "mock API mode": every endpoint the storefront calls (docs/api/*.md), answered by the
 * stateful in-browser database (db.ts). Same envelope, field names and error codes as the real backend.
 * Order matters: static paths (`/products/filters`) come before `:slug`, and `unhandledApi` is last.
 */
import type { AuthResponse, UserDto } from '../types/api'
import type { Review } from '../types/catalog'
import type { Quote } from '../types/checkout'
import type { ReturnCreateBody } from '../features/returns/types'
import { CMS_PAGES, PRODUCTS, PRODUCT_BY_ID, PRODUCT_BY_SLUG, SEED_REVIEWS, filterOptions } from './catalogData'
import { queryProducts } from './catalogQuery'
import { addItem, applyCoupon, cartDto, cartOf, clearCart, mergeGuestCart, removeItem, setQuantity } from './cartService'
import { homeData, siteConfig } from './content'
import { getDb, type MockUser, type StoredAddress } from './db'
import { ApiFail, badRequest, business, conflict, fieldError, invalid, notFound } from './errors'
import { created, pageOf, route, unhandledApi, Reply } from './mockHttp'
import { mockNotice } from './notice'
import { nextId } from './ids'
import {
  RETURN_REASONS,
  cancelOrder,
  createOrder,
  createReturn,
  findOwnOrder,
  orderDto,
  orderSummary,
  returnDto,
  returnOptions,
  trackingDto,
  usageOf,
} from './orderService'
import { BUSINESS, inr, priceLines } from './pricing'
import { WEAK_PASSWORD, isEmail, isStrongPassword, normalizeEmail, normalizePhone, parseAddress, str } from './validators'
import { categoryNodes, productCard, productDetail } from './views'

// ---- helpers ---------------------------------------------------------------------------------------------------------

function userDto(u: MockUser): UserDto {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, roles: u.roles, emailVerified: u.emailVerified, createdAt: u.createdAt }
}

function authResponse(u: MockUser): AuthResponse {
  return { accessToken: `mock-access.${u.id}.${Date.now().toString(36)}`, tokenType: 'Bearer', expiresIn: 900, user: userDto(u) }
}

const dto = ({ userId: _userId, ...address }: StoredAddress) => {
  void _userId
  return address
}

function addressesOf(userId: number): StoredAddress[] {
  // default first, then newest
  return getDb()
    .addresses.filter((a) => a.userId === userId)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.id - a.id)
}

function ownAddress(userId: number, id: number): StoredAddress {
  const found = getDb().addresses.find((a) => a.userId === userId && a.id === id)
  if (!found) throw notFound('NOT_FOUND', 'Address not found.')
  return found
}

function pageParams(query: URLSearchParams, defaultSize: number): { page: number; size: number } {
  return { page: Math.max(0, Number(query.get('page') ?? 0) || 0), size: Number(query.get('size') ?? defaultSize) || defaultSize }
}

const idParam = (v: string) => {
  const n = Number(v)
  if (!Number.isInteger(n)) throw notFound('NOT_FOUND', 'Not found.')
  return n
}

function productBySlug(slug: string) {
  const p = PRODUCT_BY_SLUG.get(decodeURIComponent(slug))
  if (!p) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.')
  return p
}

// ---- auth ------------------------------------------------------------------------------------------------------------

const authHandlers = [
  route('post', '/auth/register', async (c) => {
    const b = await c.body()
    const name = str(b.name)
    const email = normalizeEmail(b.email)
    const phone = str(b.phone) ? normalizePhone(b.phone) : undefined
    const errors = []
    if (!name) errors.push(fieldError('name', 'Name is required'))
    if (!email) errors.push(fieldError('email', 'Email is required'))
    else if (!isEmail(email)) errors.push(fieldError('email', 'Enter a valid email address'))
    if (phone === null) errors.push(fieldError('phone', 'Enter a valid 10-digit Indian mobile number'))
    if (!isStrongPassword(b.password)) errors.push(fieldError('password', WEAK_PASSWORD))
    if (errors.length > 0) throw invalid(...errors)
    const db = getDb()
    if (db.users.some((u) => u.email === email)) throw conflict('EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.')
    const user: MockUser = {
      id: nextId(db, 'user'),
      name,
      email,
      phone: phone ?? undefined,
      password: b.password as string,
      roles: ['CUSTOMER'],
      emailVerified: false,
      createdAt: new Date().toISOString(),
    }
    db.users.push(user)
    db.session = { userId: user.id }
    return created(authResponse(user))
  }),

  route('post', '/auth/login', async (c) => {
    const b = await c.body()
    const email = normalizeEmail(b.email)
    const errors = []
    if (!email) errors.push(fieldError('email', 'Email is required'))
    if (typeof b.password !== 'string' || !b.password) errors.push(fieldError('password', 'Password is required'))
    if (errors.length > 0) throw invalid(...errors)
    const db = getDb()
    const user = db.users.find((u) => u.email === email)
    if (!user || user.password !== b.password) throw new ApiFail(401, 'INVALID_CREDENTIALS', 'Invalid email or password.')
    db.session = { userId: user.id }
    return authResponse(user)
  }),

  // The refresh cookie is simulated by `db.session`: it survives a reload, exactly like the HttpOnly cookie would.
  route('post', '/auth/refresh', () => {
    const db = getDb()
    const user = db.session ? db.users.find((u) => u.id === db.session!.userId) : undefined
    if (!user) throw new ApiFail(401, 'INVALID_REFRESH_TOKEN', 'Your session has expired. Please sign in again.')
    return authResponse(user)
  }),

  route('post', '/auth/logout', () => {
    getDb().session = null
    return null
  }),

  route('post', '/auth/forgot-password', async (c) => {
    const b = await c.body()
    const email = normalizeEmail(b.email)
    if (!isEmail(email)) throw invalid(fieldError('email', 'Enter a valid email address'))
    const db = getDb()
    const user = db.users.find((u) => u.email === email)
    if (user) {
      const token = `mock-reset-${Math.random().toString(36).slice(2, 12)}`
      db.resetTokens[token] = user.id
      mockNotice({ message: `Demo mode: the reset e-mail for ${email} would contain this link.`, href: `/reset-password?token=${token}`, linkLabel: 'Open reset page' })
    }
    return null // always 200: no account enumeration
  }),

  route('post', '/auth/reset-password', async (c) => {
    const b = await c.body()
    if (!isStrongPassword(b.newPassword)) throw invalid(fieldError('newPassword', WEAK_PASSWORD))
    const db = getDb()
    const token = str(b.token)
    const userId = db.resetTokens[token]
    const user = userId ? db.users.find((u) => u.id === userId) : undefined
    if (!user) throw badRequest('INVALID_RESET_TOKEN', 'This reset link is invalid or has expired.')
    user.password = b.newPassword as string
    delete db.resetTokens[token]
    if (db.session?.userId === user.id) db.session = null // every session of the user is revoked
    return null
  }),
]

// ---- profile and addresses -------------------------------------------------------------------------------------------

const accountHandlers = [
  route('get', '/me', (c) => userDto(c.user), { auth: true }),

  route(
    'put',
    '/me',
    async (c) => {
      const b = await c.body()
      const name = str(b.name)
      const errors = []
      if (!name) errors.push(fieldError('name', 'Name is required'))
      const phone = str(b.phone) ? normalizePhone(b.phone) : undefined
      if (phone === null) errors.push(fieldError('phone', 'Enter a valid 10-digit Indian mobile number'))
      if (errors.length > 0) throw invalid(...errors)
      c.user.name = name
      c.user.phone = phone ?? undefined
      return userDto(c.user)
    },
    { auth: true },
  ),

  route(
    'put',
    '/me/password',
    async (c) => {
      const b = await c.body()
      if (!isStrongPassword(b.newPassword)) throw invalid(fieldError('newPassword', WEAK_PASSWORD))
      if (b.currentPassword !== c.user.password) throw badRequest('INVALID_CURRENT_PASSWORD', 'Your current password is incorrect.')
      c.user.password = b.newPassword as string
      return authResponse(c.user)
    },
    { auth: true },
  ),

  route('get', '/me/addresses', (c) => addressesOf(c.user.id).map(dto), { auth: true }),

  route(
    'post',
    '/me/addresses',
    async (c) => {
      const { value, errors } = parseAddress(await c.body())
      if (!value) throw invalid(...errors)
      const db = getDb()
      const own = addressesOf(c.user.id)
      if (own.length >= 20) throw business('ADDRESS_LIMIT_REACHED', 'You can save at most 20 addresses.')
      const makeDefault = own.length === 0 || value.isDefault === true
      if (makeDefault) for (const a of own) a.isDefault = false
      const address: StoredAddress = { ...value, id: nextId(db, 'address'), userId: c.user.id, type: value.type ?? 'HOME', isDefault: makeDefault }
      db.addresses.push(address)
      return created(dto(address))
    },
    { auth: true },
  ),

  route(
    'put',
    '/me/addresses/:id',
    async (c) => {
      const address = ownAddress(c.user.id, idParam(c.params.id))
      const { value, errors } = parseAddress(await c.body())
      if (!value) throw invalid(...errors)
      if (value.isDefault === true && !address.isDefault) {
        for (const a of addressesOf(c.user.id)) a.isDefault = false
        address.isDefault = true
      }
      Object.assign(address, { ...value, type: value.type ?? address.type, isDefault: address.isDefault, line2: value.line2, landmark: value.landmark })
      return dto(address)
    },
    { auth: true },
  ),

  route(
    'delete',
    '/me/addresses/:id',
    (c) => {
      const address = ownAddress(c.user.id, idParam(c.params.id))
      const db = getDb()
      db.addresses = db.addresses.filter((a) => a !== address)
      if (address.isDefault) {
        const next = addressesOf(c.user.id)[0] // newest remaining address becomes the default
        if (next) next.isDefault = true
      }
      return null
    },
    { auth: true },
  ),

  route(
    'patch',
    '/me/addresses/:id/default',
    (c) => {
      const address = ownAddress(c.user.id, idParam(c.params.id))
      for (const a of addressesOf(c.user.id)) a.isDefault = false
      address.isDefault = true
      return dto(address)
    },
    { auth: true },
  ),
]

// ---- catalogue and content (public) ----------------------------------------------------------------------------------

const catalogHandlers = [
  route('get', '/home', () => homeData(getDb().stock)),
  route('get', '/site/config', () => siteConfig()),
  route('get', '/categories', () => categoryNodes()),

  route('get', '/pages/:slug', (c) => {
    const page = CMS_PAGES[c.params.slug]
    if (!page) throw notFound('NOT_FOUND', 'Page not found.')
    return { slug: c.params.slug, title: page.title, bodyHtml: page.bodyHtml, seoTitle: page.title, seoDescription: page.seoDescription, updatedAt: '2026-11-19T10:00:00Z' }
  }),

  route('post', '/newsletter/subscribe', async (c) => {
    const email = normalizeEmail((await c.body()).email)
    if (!isEmail(email)) throw invalid(fieldError('email', 'Enter a valid email address'))
    const db = getDb()
    if (!db.newsletter.includes(email)) db.newsletter.push(email)
    return { subscribed: true, message: 'Thank you for subscribing.' }
  }),

  // Static paths first: `filters` and `suggest` must not be read as a product slug.
  route('get', '/products/filters', () => filterOptions()),

  route('get', '/products/suggest', (c) => {
    const q = (c.query.get('q') ?? '').trim().toLowerCase()
    if (q.length < 2) return []
    return [...PRODUCTS]
      .filter((p) => p.name.toLowerCase().includes(q))
      .sort((a, b) => b.soldCount - a.soldCount)
      .slice(0, 8)
      .map((p) => ({ name: p.name, slug: p.slug, imageUrl: p.images[0]?.url, price: p.salePrice, categoryName: productCard(p, getDb().stock).categoryName }))
  }),

  route('get', '/products', (c) => queryProducts(c.query, getDb().stock)),

  route('get', '/products/:slug', (c) => productDetail(productBySlug(c.params.slug), getDb().stock)),

  route('get', '/products/:slug/related', (c) => {
    const product = productBySlug(c.params.slug)
    const limit = Math.min(24, Math.max(1, Number(c.query.get('limit') ?? 8) || 8))
    const stock = getDb().stock
    const others = PRODUCTS.filter((p) => p.id !== product.id).sort((a, b) => b.soldCount - a.soldCount)
    const ordered = [...others.filter((p) => p.categoryId === product.categoryId), ...others.filter((p) => p.categoryId !== product.categoryId)]
    return ordered.slice(0, limit).map((p) => productCard(p, stock))
  }),

  route('get', '/products/:slug/reviews', (c) => {
    const product = productBySlug(c.params.slug)
    const db = getDb()
    const seeded: Review[] = SEED_REVIEWS.filter((r) => r.productId === product.id).map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      reviewerName: r.reviewerName,
      verifiedPurchase: r.verifiedPurchase,
      status: 'APPROVED',
      createdAt: r.createdAt,
    }))
    const own: Review[] = db.reviews
      .filter((r) => r.productId === product.id && r.status === 'APPROVED')
      .map((r) => ({ id: r.id, rating: r.rating, title: r.title, body: r.body, reviewerName: r.reviewerName, verifiedPurchase: true, status: r.status, createdAt: r.createdAt }))
    const all = [...seeded, ...own].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const { page, size } = pageParams(c.query, 10)
    return pageOf(all, page, Math.min(size, 50))
  }),

  route(
    'post',
    '/products/:id/reviews',
    async (c) => {
      const product = PRODUCT_BY_ID.get(idParam(c.params.id))
      if (!product) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.')
      const b = await c.body()
      const errors = []
      const rating = b.rating
      if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) errors.push(fieldError('rating', 'Rating must be between 1 and 5'))
      if (str(b.title).length > 150) errors.push(fieldError('title', 'Title must be at most 150 characters'))
      if (str(b.body).length > 2000) errors.push(fieldError('body', 'Review must be at most 2000 characters'))
      if (errors.length > 0) throw invalid(...errors)
      const db = getDb()
      const purchased = db.orders.some((o) => o.userId === c.user.id && o.status === 'DELIVERED' && o.items.some((i) => i.productId === product.id))
      if (!purchased) throw business('NOT_VERIFIED_PURCHASER', 'Only customers whose order was delivered can review this product.')
      if (db.reviews.some((r) => r.userId === c.user.id && r.productId === product.id)) throw conflict('REVIEW_ALREADY_EXISTS', 'You have already reviewed this product.')
      const lastInitial = c.user.name.trim().split(/\s+/).at(-1)?.[0]
      const reviewerName = c.user.name.trim().split(/\s+/).length > 1 ? `${c.user.name.trim().split(/\s+/)[0]} ${lastInitial}.` : c.user.name.trim()
      const review = {
        id: nextId(db, 'review'),
        productId: product.id,
        userId: c.user.id,
        rating: rating as number,
        title: str(b.title) || undefined,
        body: str(b.body) || undefined,
        reviewerName,
        status: 'PENDING' as const, // appears publicly only after a moderator approves it
        createdAt: new Date().toISOString(),
      }
      db.reviews.push(review)
      const out: Review = { id: review.id, rating: review.rating, title: review.title, body: review.body, reviewerName, verifiedPurchase: true, status: 'PENDING', createdAt: review.createdAt }
      return created(out)
    },
    { auth: true },
  ),
]

// ---- wishlist --------------------------------------------------------------------------------------------------------

function wishlistDto(userId: number) {
  const db = getDb()
  const items = (db.wishlists[userId] ?? []).flatMap((id) => {
    const p = PRODUCT_BY_ID.get(id)
    return p ? [productCard(p, db.stock)] : []
  })
  return { items, count: items.length }
}

const wishlistHandlers = [
  route('get', '/wishlist', (c) => wishlistDto(c.user.id), { auth: true }),
  route(
    'post',
    '/wishlist/items',
    async (c) => {
      const { productId } = await c.body<{ productId?: unknown }>()
      if (typeof productId !== 'number') throw invalid(fieldError('productId', 'productId is required'))
      if (!PRODUCT_BY_ID.has(productId)) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.')
      const db = getDb()
      const list = (db.wishlists[c.user.id] ??= [])
      if (!list.includes(productId)) list.unshift(productId)
      return wishlistDto(c.user.id)
    },
    { auth: true },
  ),
  route(
    'delete',
    '/wishlist/items/:productId',
    (c) => {
      const db = getDb()
      const id = idParam(c.params.productId)
      db.wishlists[c.user.id] = (db.wishlists[c.user.id] ?? []).filter((x) => x !== id)
      return wishlistDto(c.user.id)
    },
    { auth: true },
  ),
]

// ---- cart ------------------------------------------------------------------------------------------------------------

const cartHandlers = [
  route('get', '/cart', (c) => cartDto(getDb(), c.user.id), { auth: true }),
  route(
    'post',
    '/cart/items',
    async (c) => {
      const b = await c.body()
      const db = getDb()
      addItem(db, c.user.id, b.variantId, b.quantity)
      return cartDto(db, c.user.id)
    },
    { auth: true },
  ),
  route(
    'patch',
    '/cart/items/:itemId',
    async (c) => {
      const db = getDb()
      setQuantity(db, c.user.id, idParam(c.params.itemId), (await c.body()).quantity)
      return cartDto(db, c.user.id)
    },
    { auth: true },
  ),
  route(
    'delete',
    '/cart/items/:itemId',
    (c) => {
      const db = getDb()
      removeItem(db, c.user.id, idParam(c.params.itemId))
      return cartDto(db, c.user.id)
    },
    { auth: true },
  ),
  route(
    'post',
    '/cart/coupon',
    async (c) => {
      const db = getDb()
      applyCoupon(db, c.user.id, (await c.body()).code)
      return cartDto(db, c.user.id)
    },
    { auth: true },
  ),
  route(
    'delete',
    '/cart/coupon',
    (c) => {
      const db = getDb()
      cartOf(db, c.user.id).couponCode = undefined
      return cartDto(db, c.user.id)
    },
    { auth: true },
  ),
  route(
    'post',
    '/cart/merge',
    async (c) => {
      const db = getDb()
      return mergeGuestCart(db, c.user.id, (await c.body()).items)
    },
    { auth: true },
  ),
]

// ---- checkout --------------------------------------------------------------------------------------------------------

const checkoutHandlers = [
  route(
    'post',
    '/checkout/quote',
    async (c) => {
      const b = await c.body<{ addressId?: unknown; paymentMethod?: unknown }>()
      const db = getDb()
      if (b.addressId !== undefined && b.addressId !== null && !db.addresses.some((a) => a.userId === c.user.id && a.id === b.addressId)) {
        throw notFound('ADDRESS_NOT_FOUND', 'Address not found.')
      }
      const method = b.paymentMethod === 'ONLINE' ? 'ONLINE' : 'COD'
      const cart = db.carts[c.user.id]
      const priced = priceLines(cart?.items ?? [], { couponCode: cart?.couponCode, method, stock: db.stock, usageOf: usageOf(db, c.user.id) })
      const blockers: Quote['blockers'] = []
      if (priced.lines.length === 0) blockers.push({ code: 'CART_EMPTY', message: 'Your bag is empty.' })
      for (const l of priced.lines) for (const w of l.warnings) blockers.push({ code: w.code, message: `${l.productName}: ${w.message}` })
      if (priced.coupon && !priced.coupon.valid) blockers.push({ code: priced.coupon.reasonCode ?? 'COUPON_NOT_FOUND', message: priced.coupon.reasonMessage ?? 'The coupon cannot be used.' })
      if (method === 'ONLINE') blockers.push({ code: 'ONLINE_PAYMENTS_DISABLED', message: 'Online payments are not available yet. Please choose Cash on Delivery.' })
      const codOk = BUSINESS.codEnabled && priced.totalWithCodFee <= BUSINESS.codMaxOrderAmount
      if (method === 'COD' && !codOk && priced.lines.length > 0) {
        blockers.push({ code: 'COD_LIMIT_EXCEEDED', message: `Cash on delivery is available for orders up to ${inr(BUSINESS.codMaxOrderAmount)}.` })
      }
      const out: Quote = {
        items: priced.lines.map((l) => ({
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
          purchasable: l.purchasable,
          warnings: l.warnings,
        })),
        itemCount: priced.lines.reduce((n, l) => n + l.quantity, 0),
        subtotal: priced.subtotal,
        discount: priced.discount,
        shipping: priced.shipping,
        codFee: priced.codFee,
        taxIncluded: priced.taxIncluded,
        total: priced.total,
        coupon: priced.coupon,
        paymentMethod: method,
        freeShippingThreshold: priced.freeShippingThreshold,
        amountToFreeShipping: priced.amountToFreeShipping,
        hasIssues: priced.hasIssues,
        canPlaceOrder: blockers.length === 0,
        blockers,
        paymentOptions: [
          codOk
            ? { method: 'COD', label: 'Cash on Delivery', available: true, fee: BUSINESS.codFee, maxOrderAmount: BUSINESS.codMaxOrderAmount }
            : {
                method: 'COD',
                label: 'Cash on Delivery',
                available: false,
                fee: BUSINESS.codFee,
                maxOrderAmount: BUSINESS.codMaxOrderAmount,
                reasonCode: BUSINESS.codEnabled ? 'COD_LIMIT_EXCEEDED' : 'COD_DISABLED',
                reasonMessage: BUSINESS.codEnabled ? `Cash on delivery is available for orders up to ${inr(BUSINESS.codMaxOrderAmount)}.` : 'Cash on delivery is currently unavailable.',
              },
        ],
      }
      return out
    },
    { auth: true },
  ),

  route(
    'post',
    '/checkout',
    async (c) => {
      const b = await c.body<{ addressId?: unknown; paymentMethod?: unknown; customerNote?: unknown }>()
      const db = getDb()
      const key = c.request.headers.get('Idempotency-Key')
      if (key !== null && !/^[A-Za-z0-9._:-]{1,100}$/.test(key)) throw badRequest('INVALID_IDEMPOTENCY_KEY', 'The Idempotency-Key header is malformed.')
      // A replay of the same key by the same user returns the FIRST order (HTTP 200) instead of creating a second one.
      const replayed = key ? db.orders.find((o) => o.orderNumber === db.idempotency[`${c.user.id}:${key}`] && o.userId === c.user.id) : undefined
      if (replayed) return new Reply(orderDto(replayed), 200)

      const errors = []
      if (typeof b.addressId !== 'number') errors.push(fieldError('addressId', 'Choose a delivery address'))
      if (typeof b.customerNote === 'string' && b.customerNote.length > 500) errors.push(fieldError('customerNote', 'Note must be at most 500 characters'))
      if (errors.length > 0) throw invalid(...errors)
      const address = db.addresses.find((a) => a.userId === c.user.id && a.id === b.addressId)
      if (!address) throw notFound('ADDRESS_NOT_FOUND', 'Address not found.')

      const method = b.paymentMethod ?? 'COD'
      if (method === 'ONLINE') throw business('ONLINE_PAYMENTS_DISABLED', 'Online payments are not available yet. Please choose Cash on Delivery.')
      if (method !== 'COD') throw business('PAYMENT_METHOD_UNAVAILABLE', 'This payment method is not available.')
      if (!BUSINESS.codEnabled) throw business('COD_DISABLED', 'Cash on delivery is currently unavailable.')

      const cart = db.carts[c.user.id]
      if (!cart || cart.items.length === 0) throw business('CART_EMPTY', 'Your bag is empty.')
      // Strict pricing: an unusable coupon throws its COUPON_* code here, before anything is changed.
      const priced = priceLines(cart.items, { couponCode: cart.couponCode, method: 'COD', stock: db.stock, usageOf: usageOf(db, c.user.id), strict: true })
      const problem = priced.lines.flatMap((l) => l.warnings)[0]
      if (problem) throw business(problem.code, problem.message)
      if (priced.total > BUSINESS.codMaxOrderAmount) throw business('COD_LIMIT_EXCEEDED', `Cash on delivery is available for orders up to ${inr(BUSINESS.codMaxOrderAmount)}.`)

      const order = createOrder(db, {
        user: c.user,
        address,
        lines: cart.items,
        couponCode: cart.couponCode,
        note: typeof b.customerNote === 'string' ? b.customerNote.trim() : undefined,
        placedAt: new Date(),
        commit: true,
      })
      clearCart(db, c.user.id)
      if (key) db.idempotency[`${c.user.id}:${key}`] = order.orderNumber
      return created(orderDto(order))
    },
    { auth: true },
  ),
]

// ---- orders and returns ----------------------------------------------------------------------------------------------

const orderHandlers = [
  route(
    'get',
    '/orders',
    (c) => {
      const { page, size } = pageParams(c.query, 10)
      const mine = getDb()
        .orders.filter((o) => o.userId === c.user.id)
        .sort((a, b) => b.placedAt.localeCompare(a.placedAt) || b.id - a.id)
      return pageOf(mine.map(orderSummary), page, size)
    },
    { auth: true },
  ),
  route('get', '/orders/:orderNumber', (c) => orderDto(findOwnOrder(getDb(), c.user.id, c.params.orderNumber)), { auth: true }),
  route('get', '/orders/:orderNumber/tracking', (c) => trackingDto(findOwnOrder(getDb(), c.user.id, c.params.orderNumber)), { auth: true }),
  route(
    'post',
    '/orders/:orderNumber/cancel',
    async (c) => {
      const db = getDb()
      const order = findOwnOrder(db, c.user.id, c.params.orderNumber)
      const reason = (await c.body<{ reason?: unknown }>()).reason
      if (typeof reason === 'string' && reason.length > 500) throw invalid(fieldError('reason', 'Reason must be at most 500 characters'))
      cancelOrder(db, order, typeof reason === 'string' ? reason : undefined)
      return orderDto(order)
    },
    { auth: true },
  ),

  route('get', '/returns/reasons', () => RETURN_REASONS, { auth: true }),
  route('get', '/orders/:orderNumber/return-options', (c) => returnOptions(getDb(), findOwnOrder(getDb(), c.user.id, c.params.orderNumber)), { auth: true }),
  route(
    'post',
    '/orders/:orderNumber/returns',
    async (c) => {
      const db = getDb()
      const order = findOwnOrder(db, c.user.id, c.params.orderNumber)
      const b = await c.body<Partial<ReturnCreateBody>>()
      const errors = []
      if (typeof b.orderItemId !== 'number') errors.push(fieldError('orderItemId', 'Choose the item to return'))
      if (typeof b.quantity !== 'number' || !Number.isInteger(b.quantity) || b.quantity < 1) errors.push(fieldError('quantity', 'Quantity must be at least 1'))
      if (!RETURN_REASONS.some((r) => r.code === b.reason)) errors.push(fieldError('reason', 'Choose a reason'))
      if (b.type !== undefined && b.type !== 'RETURN' && b.type !== 'EXCHANGE') errors.push(fieldError('type', 'Type must be RETURN or EXCHANGE'))
      if (typeof b.comments === 'string' && b.comments.length > 1000) errors.push(fieldError('comments', 'Comments must be at most 1000 characters'))
      if (errors.length > 0) throw invalid(...errors)
      return created(returnDto(createReturn(db, c.user, order, b as ReturnCreateBody)))
    },
    { auth: true },
  ),
  route(
    'get',
    '/returns',
    (c) => {
      const { page, size } = pageParams(c.query, 10)
      const mine = getDb()
        .returns.filter((r) => r.userId === c.user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      return pageOf(mine.map(returnDto), page, size)
    },
    { auth: true },
  ),
  route(
    'get',
    '/returns/:id',
    (c) => {
      const found = getDb().returns.find((r) => r.id === Number(c.params.id) && r.userId === c.user.id)
      if (!found) throw notFound('RETURN_NOT_FOUND', 'Return request not found.')
      return returnDto(found)
    },
    { auth: true },
  ),
]

/** Every handler of the mock API, in matching order. */
export const mockHandlers = [
  ...authHandlers,
  ...accountHandlers,
  ...catalogHandlers,
  ...wishlistHandlers,
  ...cartHandlers,
  ...checkoutHandlers,
  ...orderHandlers,
  unhandledApi,
]

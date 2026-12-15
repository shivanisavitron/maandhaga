/**
 * Builds the demo shop: staff and customer accounts, 8 categories, 24 products with variants and stock, ~50 orders over a
 * year (several in every status, plus returns and refunds in every stage), coupons, reviews, newsletter subscribers and
 * all the CMS content. Deterministic (seeded PRNG); only dates are relative to the moment of seeding. Orders, returns and
 * refunds are created through the same domain functions the UI uses (domain.ts), so the data obeys the real rules.
 */
import type { AdminProduct, ProductVariant } from '../types/catalog'
import type { Order, OrderItem } from '../features/orders/types'
import type { CustomerAddress } from '../features/customers/types'
import type { CouponRecord, Db, OrderRecord, ReviewRecord, UserRecord } from './db'
import {
  CATEGORIES,
  CMS_PAGES,
  COLLECTIONS,
  COLORS,
  discountPct,
  FESTIVE_BANNERS,
  HERO_BANNERS,
  PRODUCTS,
  PROMO_BANNERS,
  SEED_REVIEWS,
  SIZES,
  TESTIMONIALS,
} from './catalogData'
import { actOnReturn, addShipment, cancelOrder, changeStock, confirmCod, createRefund, createReturn, iso, recordHistory, transitionOrder, updateRefund } from './domain'
import { DEMO_PASSWORD } from './demoAccounts'
import { DB_VERSION, nextId, seedSeq } from './ids'
import { defaultSettings } from './settingsCatalog'
import { istDay, money, recomputeRating } from './views'

const DAY = 86_400_000
const HOUR = 3_600_000

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- accounts --------------------------------------------------------------------------------------------------------

interface CustomerSeed {
  name: string
  email: string
  phone: string
  city: string
  state: string
  pincode: string
  line1: string
  blocked?: boolean
}

const CUSTOMERS: CustomerSeed[] = [
  { name: 'Demo Shopper', email: 'demo@maandhaga.test', phone: '9810012345', city: 'Pune', state: 'Maharashtra', pincode: '411001', line1: '14 Koregaon Park Road' },
  { name: 'Asha Rao', email: 'asha.rao@example.com', phone: '9876543210', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001', line1: '12 MG Road, Flat 4' },
  { name: 'Priya Sharma', email: 'priya.sharma@example.com', phone: '9812345670', city: 'Jaipur', state: 'Rajasthan', pincode: '302001', line1: '7 Civil Lines' },
  { name: 'Meera Krishnan', email: 'meera.k@example.com', phone: '9922334455', city: 'Pune', state: 'Maharashtra', pincode: '411045', line1: '221 Baner Road' },
  { name: 'Ananya Reddy', email: 'ananya.reddy@example.com', phone: '9845012345', city: 'Bengaluru', state: 'Karnataka', pincode: '560034', line1: '88 Koramangala 5th Block' },
  { name: 'Kavya Nair', email: 'kavya.nair@example.com', phone: '9700112233', city: 'Hyderabad', state: 'Telangana', pincode: '500081', line1: '31 Madhapur Main Road' },
  { name: 'Ishita Mukherjee', email: 'ishita.m@example.com', phone: '9830098300', city: 'Kolkata', state: 'West Bengal', pincode: '700019', line1: '5 Gariahat Road' },
  { name: 'Sneha Patil', email: 'sneha.patil@example.com', phone: '9967001122', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', line1: '19 Carter Road, Bandra West' },
  { name: 'Divya Thakur', email: 'divya.thakur@example.com', phone: '9818765432', city: 'New Delhi', state: 'Delhi', pincode: '110017', line1: 'B-42 Saket' },
  { name: 'Pooja Verma', email: 'pooja.verma@example.com', phone: '9415012345', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001', line1: '3 Hazratganj' },
  { name: 'Rhea Desai', email: 'rhea.desai@example.com', phone: '9825123456', city: 'Ahmedabad', state: 'Gujarat', pincode: '380015', line1: '27 Satellite Road' },
  { name: 'Aarti Lal', email: 'aarti.lal@example.com', phone: '9893011223', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001', line1: '9 Palasia' },
  { name: 'Neha Gupta', email: 'neha.gupta@example.com', phone: '9780123456', city: 'Chandigarh', state: 'Chandigarh', pincode: '160022', line1: '1150 Sector 22' },
  { name: 'Simran Kaur', email: 'simran.kaur@example.com', phone: '9876012345', city: 'Amritsar', state: 'Punjab', pincode: '143001', line1: '48 Lawrence Road', blocked: true },
]

function seedUsers(db: Db, now: number, rng: () => number): void {
  const staff: Omit<UserRecord, 'addresses' | 'createdAt' | 'emailVerified'>[] = [
    { id: 1, name: 'Meera Iyer', email: 'superadmin@maandhaga.demo', phone: '9800000001', password: DEMO_PASSWORD, role: 'SUPER_ADMIN', status: 'ACTIVE', lastLoginAt: iso(now - 2 * HOUR) },
    { id: 2, name: 'Rohan Mehta', email: 'admin@maandhaga.demo', phone: '9800000002', password: DEMO_PASSWORD, role: 'ADMIN', status: 'ACTIVE', lastLoginAt: iso(now - 5 * HOUR) },
    { id: 3, name: 'Divya Nair', email: 'ops@maandhaga.demo', phone: '9800000003', password: DEMO_PASSWORD, role: 'ADMIN', status: 'ACTIVE', lastLoginAt: iso(now - 3 * DAY) },
    { id: 4, name: 'Karan Shah', email: 'karan@maandhaga.demo', password: DEMO_PASSWORD, role: 'ADMIN', status: 'BLOCKED', lastLoginAt: iso(now - 70 * DAY) },
  ]
  staff.forEach((s, i) => db.users.push({ ...s, emailVerified: true, createdAt: iso(now - (400 - i * 20) * DAY), addresses: [] }))
  CUSTOMERS.forEach((c, i) => {
    const id = 10 + i
    const address: CustomerAddress = {
      id: id,
      fullName: c.name,
      phone: c.phone,
      line1: c.line1,
      city: c.city,
      state: c.state,
      pincode: c.pincode,
      type: 'HOME',
      isDefault: true,
    }
    const addresses = [address]
    if (i % 3 === 1) addresses.push({ ...address, id: 100 + id, type: 'WORK', line1: `Unit ${i + 3}, Business Park`, landmark: 'Opposite the metro station', isDefault: false })
    db.users.push({
      id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      password: DEMO_PASSWORD,
      role: 'CUSTOMER',
      status: c.blocked ? 'BLOCKED' : 'ACTIVE',
      emailVerified: i % 4 !== 3,
      lastLoginAt: i === 12 ? undefined : iso(now - Math.floor(rng() * 40) * DAY - Math.floor(rng() * 20) * HOUR),
      createdAt: iso(now - (i >= 10 && i <= 12 ? [24, 14, 5][i - 10] : 420 - i * 3) * DAY),
      addresses,
    })
  })
  seedSeq(db, 'user', db.users)
}

// ---- catalogue -------------------------------------------------------------------------------------------------------

function seedCatalog(db: Db, now: number): void {
  for (const c of CATEGORIES) {
    db.categories.push({
      id: c.id,
      name: c.name,
      slug: c.slug,
      imageUrl: `/placeholders/category-${c.slug}.jpg`,
      description: c.description,
      sortOrder: c.id * 10,
      active: true,
      showOnHome: true,
    })
  }
  db.categories.push(
    { id: 9, name: 'Anarkali Kurtis', slug: 'anarkali-kurtis', parentId: 1, description: 'Flared anarkali cuts.', sortOrder: 10, active: true, showOnHome: false },
    { id: 10, name: 'Silk Sarees', slug: 'silk-sarees', parentId: 5, description: 'Kanjivaram, Banarasi and Chanderi silks.', sortOrder: 10, active: true, showOnHome: false },
  )
  seedSeq(db, 'category', db.categories)
  db.sizes.push(...SIZES.map((s) => ({ ...s })))
  seedSeq(db, 'size', db.sizes)
  db.colors.push(...COLORS.map((c) => ({ ...c })))
  seedSeq(db, 'color', db.colors)

  for (const p of PRODUCTS) {
    const variants: ProductVariant[] = p.variants.map((v) => {
      // Stock is raised while orders are generated and normalised afterwards (see normaliseStock).
      const reserved = v.initialStock >= 3 && v.id % 17 === 0 ? 1 : 0
      return {
        id: v.id,
        sku: v.sku,
        sizeId: v.sizeId,
        sizeLabel: v.sizeLabel,
        colorId: v.colorId,
        colorName: v.colorName,
        colorHex: v.colorHex,
        priceOverride: v.priceOverride,
        active: true,
        onHand: v.initialStock + 1000,
        reserved,
        available: v.initialStock + 1000 - reserved,
        lowStockThreshold: v.id % 23 === 0 ? 8 : undefined,
      }
    })
    const product: AdminProduct = {
      id: p.id,
      name: p.name,
      slug: p.slug,
      skuBase: p.skuBase,
      description: p.description,
      fabric: p.fabric,
      careInstructions: p.careInstructions,
      categoryId: p.categoryId,
      mrp: p.mrp,
      salePrice: p.salePrice,
      discountPct: discountPct(p.mrp, p.salePrice),
      // One draft so every status shows up in the list.
      status: p.id === 24 ? 'DRAFT' : 'ACTIVE',
      featured: p.featured,
      festive: p.festive,
      newArrival: p.newArrival,
      soldCount: p.soldCount,
      reviewCount: 0,
      version: 0,
      createdAt: p.createdAt,
      updatedAt: p.createdAt,
      images: p.images.map((i) => ({ id: i.id, url: i.url, altText: i.altText, sortOrder: i.sortOrder, primary: i.primary })),
      variants,
    }
    db.products.push(product)
  }
  seedSeq(db, 'product', db.products)
  seedSeq(
    db,
    'variant',
    db.products.flatMap((p) => p.variants),
  )
  seedSeq(
    db,
    'image',
    db.products.flatMap((p) => p.images),
  )

  const mediaUrls = [
    ...HERO_BANNERS.flatMap((b) => [b.imageUrl, b.mobileImageUrl]),
    ...FESTIVE_BANNERS.map((b) => b.imageUrl),
    ...PROMO_BANNERS.map((b) => b.imageUrl),
    '/placeholders/logo.png',
    ...COLLECTIONS.map((c) => c.imageUrl),
    ...TESTIMONIALS.map((t) => t.avatarUrl),
    ...Array.from({ length: 11 }, (_, i) => `/placeholders/product-${i + 1}.svg`),
    '/placeholders/look-1.jpg',
  ].filter((u, i, all): u is string => Boolean(u) && all.indexOf(u) === i)
  mediaUrls.forEach((url, i) => {
    const file = url.split('/').pop() ?? 'image.svg'
    db.media.push({
      id: nextId(db, 'media'),
      url,
      storage: 'LOCAL',
      originalFilename: file,
      contentType: file.endsWith('.jpg') ? 'image/jpeg' : 'image/svg+xml',
      sizeBytes: 1800 + ((i * 397) % 2600),
      width: url.includes('hero') ? 1600 : 800,
      height: url.includes('hero') ? 800 : 1000,
      altText: file.replace(/\.(svg|jpg)$/, '').replace(/[-_]/g, ' '),
      createdAt: iso(now - (60 - i) * DAY),
    })
  })
}

// ---- orders, returns, refunds ----------------------------------------------------------------------------------------

type Path = 'PLACED' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'OUT_FOR_DELIVERY' | 'DELIVERED'
const PATH: Path[] = ['PLACED', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']

type Script =
  | 'cancel'
  | 'ret-requested'
  | 'ret-approved'
  | 'ret-picked'
  | 'ret-refund-requested'
  | 'ret-refunded'
  | 'ret-rejected'
  | 'ret-refund-processing'
  | 'exchange-requested'

interface OrderSpec {
  /** Age in days at placement (fractions allowed). */
  ageDays: number
  target: Path | 'CANCELLED'
  script?: Script
  coupon?: string
}

/** The hand-written orders: every status and every return/refund stage appears at least once. */
const SCRIPTED: OrderSpec[] = [
  // today and the last week: one in each live status
  { ageDays: 0.04, target: 'PLACED' },
  { ageDays: 0.1, target: 'PLACED', coupon: 'SAVE10' },
  { ageDays: 0.2, target: 'CONFIRMED' },
  { ageDays: 1.1, target: 'PLACED' },
  { ageDays: 1.4, target: 'CONFIRMED', coupon: 'FLAT200' },
  { ageDays: 2.2, target: 'PROCESSING' },
  { ageDays: 2.6, target: 'PROCESSING' },
  { ageDays: 3.3, target: 'SHIPPED' },
  { ageDays: 4.1, target: 'SHIPPED' },
  { ageDays: 4.7, target: 'OUT_FOR_DELIVERY' },
  { ageDays: 5.5, target: 'DELIVERED' },
  { ageDays: 6.2, target: 'DELIVERED', coupon: 'WELCOME15' },
  { ageDays: 3.9, target: 'CANCELLED', script: 'cancel' },
  // 7 to 30 days: returns and refunds in every stage
  { ageDays: 8, target: 'DELIVERED' },
  { ageDays: 9, target: 'DELIVERED', script: 'ret-requested' },
  { ageDays: 10, target: 'DELIVERED', script: 'exchange-requested' },
  { ageDays: 11, target: 'DELIVERED' },
  { ageDays: 12, target: 'DELIVERED', script: 'ret-approved' },
  { ageDays: 14, target: 'DELIVERED', script: 'ret-picked' },
  { ageDays: 15, target: 'DELIVERED', coupon: 'SAVE10' },
  { ageDays: 17, target: 'DELIVERED', script: 'ret-refund-requested' },
  { ageDays: 19, target: 'CANCELLED', script: 'cancel' },
  { ageDays: 21, target: 'DELIVERED', script: 'ret-refunded', coupon: 'SAVE10' },
  { ageDays: 24, target: 'DELIVERED', script: 'ret-rejected' },
  { ageDays: 27, target: 'DELIVERED', script: 'ret-refund-processing' },
  { ageDays: 29, target: 'DELIVERED' },
]

/** Older orders: all delivered except the odd cancellation, spread over the rest of the year for the 12-month chart. */
const HISTORY_AGES = [33, 38, 44, 51, 58, 66, 75, 84, 95, 108, 121, 134, 148, 163, 178, 194, 210, 226, 243, 259, 277, 295, 312, 330, 348, 360]

const COURIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'Ecom Express', 'India Post Speed Post']
const COUPON_DEFS: Record<string, { type: 'PERCENT' | 'FIXED'; value: number; maxDiscount?: number; minOrder: number }> = {
  SAVE10: { type: 'PERCENT', value: 10, maxDiscount: 500, minOrder: 999 },
  WELCOME15: { type: 'PERCENT', value: 15, maxDiscount: 750, minOrder: 1499 },
  FLAT200: { type: 'FIXED', value: 200, minOrder: 1499 },
  FESTIVE20: { type: 'PERCENT', value: 20, maxDiscount: 1500, minOrder: 4999 },
}

function discountFor(code: string | undefined, subtotal: number): { code?: string; amount: number } {
  const def = code ? COUPON_DEFS[code] : undefined
  if (!def || subtotal < def.minOrder) return { amount: 0 }
  let amount = def.type === 'PERCENT' ? money((subtotal * def.value) / 100) : Math.min(def.value, subtotal)
  if (def.maxDiscount !== undefined) amount = Math.min(amount, def.maxDiscount)
  return { code, amount: money(Math.max(0, Math.min(amount, subtotal))) }
}

function buildOrder(db: Db, spec: OrderSpec, index: number, now: number, rng: () => number, usedNumbers: Set<string>): OrderRecord {
  const customers = db.users.filter((u) => u.role === 'CUSTOMER')
  const placed = now - spec.ageDays * DAY
  // The blocked customer only has old orders; everyone else rotates.
  const existing = customers.filter((u) => Date.parse(u.createdAt) <= placed)
  const pool = spec.ageDays < 60 ? existing.filter((u) => u.status === 'ACTIVE') : existing
  const customer = pool[(index * 5 + Math.floor(rng() * pool.length)) % pool.length]

  const lineCount = rng() < 0.55 ? 1 : rng() < 0.7 ? 2 : 3
  const items: OrderItem[] = []
  const chosen = new Set<number>()
  while (items.length < lineCount) {
    const product = db.products[Math.floor(rng() * db.products.length)]
    if (chosen.has(product.id) || product.id === 24) continue
    const candidates = product.variants.filter((v) => v.available > 900)
    const variant = candidates[Math.floor(rng() * candidates.length)]
    chosen.add(product.id)
    const quantity = product.categoryId === 8 || product.salePrice > 5000 ? 1 : rng() < 0.75 ? 1 : 2
    const unitPrice = variant.priceOverride ?? product.salePrice
    items.push({
      id: nextId(db, 'orderItem'),
      variantId: variant.id,
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      sku: variant.sku,
      size: variant.sizeLabel,
      color: variant.colorName,
      imageUrl: product.images.find((i) => i.primary)?.url,
      unitPrice,
      mrp: product.mrp,
      quantity,
      lineTotal: money(unitPrice * quantity),
    })
  }
  const subtotal = money(items.reduce((s, i) => s + i.lineTotal, 0))
  const { code, amount: discount } = discountFor(spec.coupon, subtotal)
  const discounted = money(subtotal - discount)
  const shipping = discounted >= 1999 ? 0 : 99
  const codFee = 49
  const total = money(discounted + shipping + codFee)

  let orderNumber = ''
  do {
    orderNumber = `MD-${istDay(placed).replaceAll('-', '')}-${String(10000 + Math.floor(rng() * 89999))}`
  } while (usedNumbers.has(orderNumber))
  usedNumbers.add(orderNumber)

  const address = customer.addresses[0]
  const order: Order = {
    id: nextId(db, 'order'),
    orderNumber,
    status: 'PLACED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_PENDING',
    subtotal,
    discount,
    shipping,
    codFee,
    taxIncluded: money((discounted * 5) / 105),
    total,
    couponCode: code,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    items,
    shippingAddress: {
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      landmark: address.landmark,
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    },
    customerEmail: customer.email,
    customerPhone: customer.phone,
    customerNote: index % 9 === 4 ? 'Please call before delivery.' : undefined,
    placedAt: iso(placed),
  }
  const rec: OrderRecord = {
    id: order.id,
    customerId: customer.id,
    order,
    payment: { id: nextId(db, 'payment'), provider: 'COD', method: 'cod', amount: total, currency: 'INR', status: 'COD_PENDING' },
    history: [],
    shipments: [],
  }
  db.orders.push(rec)
  recordHistory(db, rec, undefined, 'PLACED', 'Order placed (Cash on Delivery)', customer.id, placed)
  for (const item of items) {
    changeStock(db, item.variantId as number, -item.quantity, 'COMMIT', { reference: orderNumber, note: 'Cash on delivery order', actorId: customer.id, at: placed })
  }
  return rec
}

/** Walks an order forward along the happy path up to `target`, spreading the steps between placement and now. */
function advance(db: Db, rec: OrderRecord, target: Path, now: number, rng: () => number): void {
  const placed = Date.parse(rec.order.placedAt)
  const steps = PATH.indexOf(target)
  const span = Math.min(now - placed - 5 * 60_000, 5 * DAY)
  const staff = [2, 3][Math.floor(rng() * 2)]
  for (let j = 1; j <= steps; j++) {
    const at = placed + (span * j) / (steps + 1)
    const step = PATH[j]
    if (step === 'CONFIRMED') confirmCod(db, rec, { actorId: staff, at })
    else if (step === 'PROCESSING') transitionOrder(db, rec, 'PROCESSING', { actorId: staff, note: 'Packing your order', at })
    else if (step === 'SHIPPED') {
      const tracking = String(Math.floor(rng() * 9_000_000_000) + 1_000_000_000)
      addShipment(db, rec, { courier: COURIERS[Math.floor(rng() * COURIERS.length)], trackingNumber: tracking, trackingUrl: `https://track.example/${tracking}` }, { actorId: staff, at })
    } else if (step === 'OUT_FOR_DELIVERY') transitionOrder(db, rec, 'OUT_FOR_DELIVERY', { actorId: staff, note: 'Out for delivery', at })
    else if (step === 'DELIVERED') transitionOrder(db, rec, 'DELIVERED', { actorId: staff, note: 'Delivered. Cash collected.', at })
  }
}

function runScript(db: Db, rec: OrderRecord, script: Script, now: number, rng: () => number): void {
  const staff = 2
  const delivered = Date.parse(rec.order.deliveredAt ?? rec.order.placedAt)
  let clock = Math.min(delivered + 20 * HOUR, now - 6 * HOUR)
  const tick = () => {
    clock = Math.min(clock + 7 * HOUR, now - 10 * 60_000)
    return clock
  }
  const item = rec.order.items[0]
  const reasons = ['WRONG_SIZE', 'COLOUR_DIFFERENT', 'QUALITY_ISSUE', 'DAMAGED_OR_DEFECTIVE', 'NOT_AS_DESCRIBED']
  const reason = reasons[Math.floor(rng() * reasons.length)]

  if (script === 'cancel') {
    cancelOrder(db, rec, ['Customer asked to cancel the order.', 'Ordered by mistake.', 'Out of stock in the chosen colour.'][Math.floor(rng() * 3)], { actorId: staff, at: Math.min(Date.parse(rec.history[rec.history.length - 1].at) + 3 * HOUR, now - 60_000) })
    return
  }
  const ret = createReturn(db, {
    orderId: rec.id,
    orderItemId: item.id,
    quantity: 1,
    type: script === 'exchange-requested' ? 'EXCHANGE' : 'RETURN',
    reason,
    comments: reason === 'WRONG_SIZE' ? 'It runs small. I would like the next size up.' : undefined,
    at: tick(),
  })
  if (script === 'ret-requested' || script === 'exchange-requested') return
  actOnReturn(db, ret, script === 'ret-rejected' ? 'REJECT' : 'APPROVE', {
    actorId: staff,
    at: tick(),
    note: script === 'ret-rejected' ? 'The item shows signs of wear and washing, so it is outside the return conditions.' : 'Approved. Our courier will pick it up within two days.',
  })
  if (script === 'ret-approved' || script === 'ret-rejected') return
  actOnReturn(db, ret, 'MARK_PICKED_UP', { actorId: staff, at: tick(), note: 'Picked up by the courier.' })
  if (script === 'ret-picked') return
  actOnReturn(db, ret, 'MARK_RECEIVED', { actorId: staff, at: tick(), restock: script !== 'ret-refund-requested', note: script === 'ret-refund-requested' ? 'Received with a torn seam: not restocked.' : 'Received in good condition.' })
  const refund = createRefund(db, { returnId: ret.id, reason: `Return #${ret.id} received`, actorId: staff, at: tick() })
  if (script === 'ret-refund-requested') return
  updateRefund(db, refund, { status: 'APPROVED', note: 'Approved by accounts.' }, { actorId: staff, at: tick() })
  updateRefund(db, refund, { status: 'PROCESSING' }, { actorId: staff, at: tick() })
  if (script === 'ret-refund-processing') return
  updateRefund(db, refund, { status: 'REFUNDED', note: 'Paid to the customer by bank transfer.' }, { actorId: staff, at: tick() })
  actOnReturn(db, ret, 'CLOSE', { actorId: staff, at: tick() })
}

function seedOrders(db: Db, now: number, rng: () => number): void {
  const specs: OrderSpec[] = [...SCRIPTED]
  HISTORY_AGES.forEach((age, i) => {
    const wiggle = (i * 7) % 5 === 0 ? 0.4 : 0
    const couponCycle = ['SAVE10', undefined, 'FLAT200', undefined, undefined, 'WELCOME15', undefined, 'FESTIVE20'][i % 8]
    if (i % 9 === 5) specs.push({ ageDays: age + wiggle, target: 'CANCELLED', script: 'cancel', coupon: couponCycle })
    else specs.push({ ageDays: age + wiggle, target: 'DELIVERED', coupon: couponCycle })
  })
  // A few extra busy days in the last month so the 30-day chart has some texture.
  for (const age of [13.2, 16.4, 20.1, 22.5, 25.3, 28.1]) specs.push({ ageDays: age, target: 'DELIVERED', coupon: age > 20 ? 'SAVE10' : undefined })
  specs.sort((a, b) => b.ageDays - a.ageDays)

  const used = new Set<string>()
  specs.forEach((spec, index) => {
    const rec = buildOrder(db, spec, index, now, rng, used)
    if (spec.target !== 'CANCELLED') advance(db, rec, spec.target, now, rng)
    else if (spec.script === 'cancel') {
      // A cancelled order got as far as confirmed or processing first.
      advance(db, rec, index % 2 === 0 ? 'CONFIRMED' : 'PROCESSING', now, rng)
    }
    if (spec.script) runScript(db, rec, spec.script, now, rng)
  })
  seedSeq(db, 'order', db.orders)
}

/**
 * Orders were generated against inflated stock; this sets the live stock levels to the catalogue values and writes the
 * "Initial stock" ledger row so that ledger and stock add up for every variant.
 */
function normaliseStock(db: Db, now: number): void {
  for (const product of db.products) {
    const original = PRODUCTS.find((p) => p.id === product.id)!
    for (const variant of product.variants) {
      // The shared catalogue stock is on the lean side for a back office: lift healthy lines, keep the deliberately low ones.
      const base = original.variants.find((v) => v.id === variant.id)!.initialStock
      const target = base >= 4 ? base + 4 : base
      const ledgerNet = db.movements.filter((m) => m.variantId === variant.id).reduce((sum, m) => sum + (m.type === 'COMMIT' ? -m.quantity : m.type === 'RESTOCK' ? m.quantity : m.quantity), 0)
      variant.onHand = target
      variant.reserved = Math.min(variant.reserved, target)
      variant.available = target - variant.reserved
      // initial + ledgerNet = target  =>  initial = target - ledgerNet
      db.movements.push({ id: 0, variantId: variant.id, type: 'ADJUST', quantity: target - ledgerNet, note: 'Initial stock', createdAt: iso(now - 400 * DAY) })
    }
    product.updatedAt = product.createdAt
  }
  // Ledger rows in chronological order with fresh ids (newest first is applied by the API).
  db.movements.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  db.movements.forEach((m, i) => {
    m.id = i + 1
  })
  db.seq.movement = db.movements.length
  // A couple of manual corrections made by staff, to show the ADJUST rows with a reason.
  const sample = db.products[0].variants[1]
  db.movements.push({ id: nextId(db, 'movement'), variantId: sample.id, type: 'ADJUST', quantity: -2, note: 'Damaged in storage', actorUserId: 2, createdAt: iso(now - 9 * DAY) })
  sample.onHand -= 2
  sample.available -= 2
  const sample2 = db.products[4].variants[2]
  db.movements.push({ id: nextId(db, 'movement'), variantId: sample2.id, type: 'ADJUST', quantity: 6, note: 'Restocked after the supplier delivery', actorUserId: 3, createdAt: iso(now - 4 * DAY) })
  sample2.onHand += 6
  sample2.available += 6
}

// ---- coupons, reviews, newsletter ------------------------------------------------------------------------------------

function seedCoupons(db: Db, now: number): void {
  const used = (code: string) => db.orders.filter((o) => o.order.couponCode === code && o.order.status !== 'CANCELLED').length
  const base = { startsAt: undefined, expiresAt: undefined, usageLimit: undefined, perUserLimit: undefined, maxDiscount: undefined, enabled: true }
  const list: Omit<CouponRecord, 'id' | 'createdAt' | 'updatedAt'>[] = [
    { ...base, code: 'SAVE10', description: '10% off (up to ₹500) on orders above ₹999', type: 'PERCENT', value: 10, maxDiscount: 500, minOrderAmount: 999, usedCount: used('SAVE10') + 31 },
    { ...base, code: 'WELCOME15', description: '15% off your first order (up to ₹750) on orders above ₹1,499', type: 'PERCENT', value: 15, maxDiscount: 750, minOrderAmount: 1499, perUserLimit: 1, usedCount: used('WELCOME15') + 18 },
    { ...base, code: 'FLAT200', description: '₹200 off on orders above ₹1,499', type: 'FIXED', value: 200, minOrderAmount: 1499, usedCount: used('FLAT200') + 9 },
    {
      ...base,
      code: 'FESTIVE20',
      description: '20% off (up to ₹1,500) on orders above ₹4,999',
      type: 'PERCENT',
      value: 20,
      maxDiscount: 1500,
      minOrderAmount: 4999,
      startsAt: iso(now - 20 * DAY),
      expiresAt: iso(now + 40 * DAY),
      usageLimit: 200,
      usedCount: used('FESTIVE20') + 4,
    },
    { ...base, code: 'EXPIRED10', description: 'An expired coupon', type: 'PERCENT', value: 10, minOrderAmount: 0, startsAt: iso(now - 120 * DAY), expiresAt: iso(now - 30 * DAY), usedCount: 12 },
    { ...base, code: 'DIWALI25', description: 'Scheduled festive offer: 25% off (up to ₹2,000)', type: 'PERCENT', value: 25, maxDiscount: 2000, minOrderAmount: 2999, startsAt: iso(now + 30 * DAY), expiresAt: iso(now + 45 * DAY), usedCount: 0 },
    { ...base, code: 'FIRST100', description: 'Launch offer for the first 100 customers: ₹100 off', type: 'FIXED', value: 100, minOrderAmount: 799, usageLimit: 100, usedCount: 100 },
    { ...base, code: 'OLDSALE', description: 'Retired end-of-season sale (disabled)', type: 'PERCENT', value: 30, maxDiscount: 1000, minOrderAmount: 1999, enabled: false, usedCount: 7 },
  ]
  list.forEach((c, i) => {
    const id = nextId(db, 'coupon')
    db.coupons.push({ ...c, id, createdAt: iso(now - (200 - i * 12) * DAY), updatedAt: iso(now - (30 - i) * DAY) })
  })
}

function seedReviews(db: Db, now: number, rng: () => number): void {
  const customers = db.users.filter((u) => u.role === 'CUSTOMER' && u.status === 'ACTIVE')
  const per = new Map<number, Set<number>>()
  const add = (productId: number, rating: number, title: string, body: string, status: ReviewRecord['status'], verified: boolean, createdAt: string) => {
    const taken = per.get(productId) ?? new Set<number>()
    const reviewer = customers.find((c) => !taken.has(c.id)) ?? customers[0]
    // One review per user and product (the unique constraint of the real schema).
    const pool = customers.filter((c) => !taken.has(c.id))
    const chosen = pool.length > 0 ? pool[Math.floor(rng() * pool.length)] : reviewer
    taken.add(chosen.id)
    per.set(productId, taken)
    db.reviews.push({ id: nextId(db, 'review'), productId, reviewerId: chosen.id, rating, title, body, status, verifiedPurchase: verified, createdAt, updatedAt: createdAt })
  }
  for (const r of SEED_REVIEWS) add(r.productId, r.rating, r.title, r.body, 'APPROVED', r.verifiedPurchase, iso(now - (30 + (r.id % 90)) * DAY))
  const pending: [number, number, string, string][] = [
    [1, 5, 'Beautiful print', 'The block print is crisp and the cotton is soft. Fits true to size.'],
    [13, 5, 'Worth the splurge', 'The zari border is stunning. It drapes well and arrived neatly folded.'],
    [16, 4, 'Lovely, slightly long', 'Gorgeous embroidery. I had to hem it by an inch.'],
    [2, 3, 'Colour is lighter', 'The ivory looks more cream than in the photos. Fabric is still lovely.'],
    [20, 5, 'Perfect daily kurti', 'Ordered two more. Washes beautifully.'],
    [22, 2, 'Clasp came loose', 'The earrings are pretty but the clasp on one came loose in a day.'],
  ]
  pending.forEach(([productId, rating, title, body], i) => add(productId, rating, title, body, 'PENDING', i % 3 !== 2, iso(now - (i * 0.8 + 0.2) * DAY)))
  add(8, 1, 'Not what I ordered', 'Totally unrelated complaint about courier delay. Product itself not reviewed.', 'REJECTED', false, iso(now - 6 * DAY))
  add(15, 5, 'Buy now at cheap price click here', 'Spam link removed by the moderator.', 'REJECTED', false, iso(now - 11 * DAY))
  for (const p of db.products) recomputeRating(db, p.id)
}

function seedSubscribers(db: Db, now: number, rng: () => number): void {
  const names = ['aditi', 'bhavna', 'charu', 'deepa', 'esha', 'farah', 'gauri', 'hema', 'indu', 'jaya', 'kriti', 'lata', 'mira', 'nisha', 'omana', 'padma', 'qadira', 'rekha', 'sara', 'tanvi', 'uma', 'vidya', 'wafa', 'yamini']
  const domains = ['gmail.com', 'outlook.com', 'yahoo.in', 'example.com']
  const emails = [...names.map((n, i) => `${n}.${['s', 'k', 'r', 'm'][i % 4]}@${domains[i % domains.length]}`), ...db.users.filter((u) => u.role === 'CUSTOMER').slice(0, 6).map((u) => u.email)]
  emails.forEach((email, i) => {
    const subscribedAt = now - (i * 11 + Math.floor(rng() * 6)) * DAY - Math.floor(rng() * 20) * HOUR
    const gone = i % 7 === 4
    db.subscribers.push({
      id: nextId(db, 'subscriber'),
      email,
      status: gone ? 'UNSUBSCRIBED' : 'SUBSCRIBED',
      subscribedAt: iso(subscribedAt),
      unsubscribedAt: gone ? iso(Math.min(subscribedAt + 25 * DAY, now - 2 * HOUR)) : undefined,
    })
  })
}

// ---- CMS -------------------------------------------------------------------------------------------------------------

function seedCms(db: Db, now: number): void {
  db.settings = defaultSettings()
  const stamp = (offset: number) => iso(now - offset * DAY)

  const banner = (b: (typeof HERO_BANNERS)[number], sortOrder: number, extra: Partial<Db['banners'][number]> = {}) =>
    db.banners.push({ ...b, id: nextId(db, 'banner'), sortOrder, active: true, createdAt: stamp(90), updatedAt: stamp(10), ...extra })
  HERO_BANNERS.forEach((b, i) => banner(b, i * 10))
  banner(
    { id: 0, placement: 'HERO', title: 'Monsoon Cottons', subtitle: 'Light, quick-dry cottons for the rains.', cta1Label: 'Shop Now', cta1Url: '/shop', imageUrl: '/placeholders/hero-2.jpg', mobileImageUrl: '/placeholders/hero-mobile.jpg', textPosition: 'RIGHT' },
    20,
    { active: false },
  )
  banner(
    { id: 0, placement: 'HERO', title: 'Wedding Season Preview', subtitle: 'Opens soon: silks, zari and statement sets.', cta1Label: 'Explore Collection', cta1Url: '/shop?category=festive-collection', imageUrl: '/placeholders/hero-1.jpg', mobileImageUrl: '/placeholders/hero-mobile.jpg', textPosition: 'CENTER' },
    30,
    { startsAt: iso(now + 12 * DAY), endsAt: iso(now + 60 * DAY) },
  )
  FESTIVE_BANNERS.forEach((b, i) => banner(b, i * 10))
  PROMO_BANNERS.forEach((b, i) => banner(b, i * 10))
  seedSeq(db, 'banner', db.banners)

  const sectionDefs: [string, string, string, Record<string, unknown>][] = [
    ['categories', 'Shop by Category', 'Find your perfect style', { limit: 8 }],
    ['new_arrivals', 'New Arrivals', 'Fresh from our latest collection', { limit: 8 }],
    ['best_sellers', 'Best Sellers', 'Loved by our customers', { limit: 8 }],
    ['collections', 'Curated Collections', 'Edits for every occasion', { limit: 4 }],
    ['festive', 'Festive Edit', 'Dressed for celebration', { limit: 8 }],
    ['testimonials', 'Words from Our Customers', 'Stories from the MAANDHAGA circle', { limit: 6 }],
    ['newsletter', 'Stay in Touch', 'Subscribe for new arrivals and offers', {}],
  ]
  sectionDefs.forEach(([sectionKey, title, subtitle, config], i) =>
    db.sections.push({ id: nextId(db, 'section'), sectionKey, title, subtitle, sortOrder: (i + 1) * 10, visible: true, config, updatedAt: stamp(20 - i) }),
  )

  COLLECTIONS.forEach((c, i) =>
    db.collections.push({ id: nextId(db, 'collection'), name: c.name, slug: c.slug, description: c.description, imageUrl: c.imageUrl, sortOrder: (i + 1) * 10, active: true, productIds: [...c.productIds], createdAt: stamp(80), updatedAt: stamp(15) }),
  )
  TESTIMONIALS.forEach((t, i) => db.testimonials.push({ ...t, sortOrder: (i + 1) * 10, active: true, createdAt: stamp(70), updatedAt: stamp(12) }))
  db.testimonials.push({
    id: 7,
    customerName: 'Test Customer',
    location: 'Surat',
    quote: 'Placeholder quote kept hidden until a real customer story replaces it.',
    rating: 5,
    avatarUrl: '/placeholders/avatar-1.svg',
    sortOrder: 70,
    active: false,
    createdAt: stamp(30),
    updatedAt: stamp(30),
  })
  seedSeq(db, 'testimonial', db.testimonials)

  Object.entries(CMS_PAGES).forEach(([slug, p], i) =>
    db.pages.push({ id: nextId(db, 'page'), slug, title: p.title, bodyHtml: p.bodyHtml, seoTitle: p.title, seoDescription: p.seoDescription, published: true, createdAt: stamp(100), updatedAt: stamp(40 - i * 5) }),
  )
  db.pages.push({
    id: nextId(db, 'page'),
    slug: 'size-guide',
    title: 'Size Guide',
    bodyHtml: '<p><em>Draft.</em> Measurement chart coming soon.</p><table><thead><tr><th>Size</th><th>Bust (in)</th><th>Waist (in)</th></tr></thead><tbody><tr><td>S</td><td>34</td><td>28</td></tr><tr><td>M</td><td>36</td><td>30</td></tr><tr><td>L</td><td>38</td><td>32</td></tr></tbody></table>',
    seoTitle: 'Size Guide',
    seoDescription: 'Find your size at MAANDHAGA.',
    published: false,
    createdAt: stamp(6),
    updatedAt: stamp(2),
  })

  const menu = (m: Db['menus'][number]['menu'], items: [string, string, boolean?][]) =>
    items.forEach(([label, url, newTab], i) => db.menus.push({ id: nextId(db, 'menu'), menu: m, label, url, sortOrder: (i + 1) * 10, active: true, openInNewTab: Boolean(newTab), updatedAt: stamp(25) }))
  menu('HEADER', [
    ['New Arrivals', '/shop?sort=newest'],
    ['Kurtis', '/shop?category=kurtis'],
    ['Ethnic Suits', '/shop?category=ethnic-suits'],
    ['Sarees', '/shop?category=sarees'],
    ['Festive', '/shop?category=festive-collection'],
    ['Shop All', '/shop'],
  ])
  menu('FOOTER_SHOP', [
    ['All Products', '/shop'],
    ['New Arrivals', '/shop?sort=newest'],
    ['Best Sellers', '/shop?sort=popular'],
    ['Dresses', '/shop?category=dresses'],
    ['Co-ord Sets', '/shop?category=co-ord-sets'],
  ])
  menu('FOOTER_HELP', [
    ['Shipping Policy', '/pages/shipping-policy'],
    ['Return Policy', '/pages/return-policy'],
    ['My Orders', '/account/orders'],
    ['Contact Us', '/pages/contact'],
  ])
  menu('FOOTER_COMPANY', [
    ['About Us', '/pages/about'],
    ['Privacy Policy', '/pages/privacy-policy'],
    ['Terms and Conditions', '/pages/terms'],
  ])
  menu('SOCIAL', [
    ['Instagram', 'https://instagram.com/maandhaga', true],
    ['Pinterest', 'https://pinterest.com/maandhaga', true],
  ])
}

/** The complete demo database. `now` is only used for relative dates; everything else is deterministic. */
export function seedDb(now: number): Db {
  const rng = mulberry32(20261201)
  const db: Db = {
    version: DB_VERSION,
    anchor: Math.floor(now / DAY) * DAY,
    seq: {},
    users: [],
    categories: [],
    sizes: [],
    colors: [],
    products: [],
    movements: [],
    media: [],
    orders: [],
    returns: [],
    refunds: [],
    coupons: [],
    reviews: [],
    subscribers: [],
    settings: {},
    banners: [],
    sections: [],
    collections: [],
    testimonials: [],
    pages: [],
    menus: [],
  }
  seedUsers(db, now, rng)
  seedCatalog(db, now)
  seedOrders(db, now, rng)
  normaliseStock(db, now)
  seedCoupons(db, now)
  seedReviews(db, now, rng)
  seedSubscribers(db, now, rng)
  seedCms(db, now)
  return db
}

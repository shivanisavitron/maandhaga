/**
 * Initial state of the mock database: the demo customer with two addresses, a wishlist and a small order history that
 * shows every screen of the account area (a delivered order that can still be returned and reviewed, a shipped order
 * with tracking, a fresh cancellable order, a cancelled one, and a refunded return). Dates are relative to "now".
 */
import { PRODUCT_BY_ID, variantsInitialStock } from './catalogData'
import type { DbState, MockUser, StoredAddress } from './db'
import { advanceOrder, createOrder, recordStatus } from './orderService'
import { nextId } from './ids'

import { DEMO_EMAIL, DEMO_PASSWORD } from './demoAccount'

export { DEMO_EMAIL, DEMO_PASSWORD }

const HOUR = 3_600_000
const DAY = 24 * HOUR

function variantOf(productId: number, size: string, color: string): number {
  const v = PRODUCT_BY_ID.get(productId)?.variants.find((x) => x.sizeLabel === size && x.colorName === color)
  if (!v) throw new Error(`mock seed: no variant ${productId}/${size}/${color}`)
  return v.id
}

export function seedDb(now = Date.now()): DbState {
  const db: DbState = {
    version: 1,
    ids: { user: 0, address: 0, cartItem: 75, order: 300, orderItem: 610, shipment: 8, ret: 13, review: 1000, refund: 4 },
    users: [],
    session: null,
    stock: variantsInitialStock(),
    addresses: [],
    carts: {},
    wishlists: {},
    orders: [],
    returns: [],
    reviews: [],
    couponUsage: {},
    newsletter: [],
    idempotency: {},
    resetTokens: {},
  }

  const user: MockUser = {
    id: nextId(db, 'user'),
    name: 'Ananya Rao',
    email: DEMO_EMAIL,
    phone: '9876543210',
    password: DEMO_PASSWORD,
    roles: ['CUSTOMER'],
    emailVerified: true,
    createdAt: new Date(now - 60 * DAY).toISOString(),
  }
  db.users.push(user)

  const home: StoredAddress = {
    id: nextId(db, 'address'),
    userId: user.id,
    fullName: 'Ananya Rao',
    phone: '9876543210',
    line1: '12, 4th Cross, Indiranagar',
    line2: 'Near Metro Station',
    landmark: 'Opposite the bakery',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    type: 'HOME',
    isDefault: true,
  }
  const work: StoredAddress = {
    id: nextId(db, 'address'),
    userId: user.id,
    fullName: 'Ananya Rao',
    phone: '9876543210',
    line1: 'Prestige Tech Park, Outer Ring Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560103',
    type: 'WORK',
    isDefault: false,
  }
  db.addresses.push(home, work)
  db.wishlists[user.id] = [19, 13, 8]

  const place = (lines: { variantId: number; quantity: number }[], ageMs: number, digits: number, couponCode?: string) =>
    createOrder(db, { user, address: home, lines, couponCode, placedAt: new Date(now - ageMs), commit: false, digits })

  // 1. Delivered about two days ago: inside the 7-day return window, so it can be returned and its products reviewed.
  const delivered = place(
    [
      { variantId: variantOf(1, 'M', 'Mustard'), quantity: 2 },
      { variantId: variantOf(2, 'S', 'Ivory'), quantity: 1 },
    ],
    5 * DAY,
    48213,
  )
  const t1 = Date.parse(delivered.placedAt)
  for (const h of [2, 20, 30, 66, 70]) advanceOrder(db, delivered, new Date(t1 + h * HOUR))

  // 2. Shipped yesterday, with courier and tracking number.
  const shipped = place([{ variantId: variantOf(5, 'M', 'Rose'), quantity: 1 }], 2 * DAY, 51877)
  const t2 = Date.parse(shipped.placedAt)
  for (const h of [1, 10, 26]) advanceOrder(db, shipped, new Date(t2 + h * HOUR))

  // 3. Placed a few minutes ago with a coupon: still cancellable.
  place(
    [
      { variantId: variantOf(7, 'M', 'Peach'), quantity: 1 },
      { variantId: variantOf(24, 'FREE', 'Maroon'), quantity: 1 },
    ],
    40 * 60_000,
    60331,
    'SAVE10',
  )

  // 4. Cancelled by the customer ten days ago.
  const cancelled = place([{ variantId: variantOf(10, 'M', 'Ivory'), quantity: 1 }], 10 * DAY, 39120)
  const t4 = new Date(Date.parse(cancelled.placedAt) + 3 * HOUR)
  recordStatus(cancelled, 'CANCELLED', 'Ordered by mistake', t4)
  cancelled.cancelledAt = t4.toISOString()
  cancelled.cancelReason = 'Ordered by mistake'

  // 5. Delivered 3 weeks ago, returned (wrong size) and refunded.
  const refunded = place([{ variantId: variantOf(8, 'L', 'Teal'), quantity: 1 }], 25 * DAY, 27744)
  const t5 = Date.parse(refunded.placedAt)
  for (const h of [2, 20, 30, 66, 70]) advanceOrder(db, refunded, new Date(t5 + h * HOUR))
  const returnedAt = new Date(t5 + 4 * DAY)
  recordStatus(refunded, 'RETURN_REQUESTED', 'Return requested by the customer', returnedAt)
  recordStatus(refunded, 'RETURNED', 'Return received', new Date(returnedAt.getTime() + 2 * DAY))
  const refundedAt = new Date(returnedAt.getTime() + 3 * DAY)
  recordStatus(refunded, 'REFUNDED', 'Refund processed', refundedAt)
  refunded.paymentStatus = 'REFUNDED'
  const line = refunded.items[0]
  db.returns.push({
    id: nextId(db, 'ret'),
    userId: user.id,
    orderId: refunded.id,
    orderNumber: refunded.orderNumber,
    orderItemId: line.id,
    productName: line.productName,
    sku: line.sku,
    size: line.size,
    color: line.color,
    imageUrl: line.imageUrl,
    unitPrice: line.unitPrice,
    quantity: 1,
    type: 'RETURN',
    reason: 'WRONG_SIZE',
    reasonLabel: 'Size or fit is not right',
    comments: 'Runs a size small.',
    status: 'CLOSED',
    adminNote: 'Thank you. Your refund has been processed to the bank account you shared.',
    refunds: [{ id: nextId(db, 'refund'), amount: refunded.total, status: 'REFUNDED', processedAt: refundedAt.toISOString() }],
    createdAt: returnedAt.toISOString(),
    updatedAt: refundedAt.toISOString(),
  })

  return db
}

/** Server-side cart of the mock (docs/api/cart.md): lines, stock rules, coupon and the priced `Cart` DTO. */
import type { Cart, CartItem, MergeResult } from '../types/cart'
import { VARIANT_BY_ID } from './catalogData'
import type { DbState, StoredCart } from './db'
import { business, fieldError, invalid, notFound } from './errors'
import { nextId } from './ids'
import { usageOf } from './orderService'
import { BUSINESS, priceLines, validateCoupon } from './pricing'

export function cartOf(db: DbState, userId: number): StoredCart {
  return (db.carts[userId] ??= { id: 1000 + userId, items: [] })
}

function summary(p: ReturnType<typeof priceLines>): Cart['summary'] {
  return {
    subtotal: p.subtotal,
    discount: p.discount,
    shipping: p.shipping,
    codFee: p.codFee,
    taxIncluded: p.taxIncluded,
    total: p.total,
    freeShippingThreshold: p.freeShippingThreshold,
    amountToFreeShipping: p.amountToFreeShipping,
    coupon: p.coupon,
    hasIssues: p.hasIssues,
  }
}

export function cartDto(db: DbState, userId: number): Cart {
  const cart = db.carts[userId]
  if (!cart || cart.items.length === 0) {
    return { items: [], itemCount: 0, summary: summary(priceLines([], { method: null, stock: db.stock })) }
  }
  const priced = priceLines(cart.items, { couponCode: cart.couponCode, method: null, stock: db.stock, usageOf: usageOf(db, userId) })
  const items: CartItem[] = cart.items.map((stored, i) => {
    const l = priced.lines[i]
    return {
      id: stored.id,
      variantId: l.variantId,
      productId: l.productId,
      productName: l.productName,
      slug: l.slug,
      imageUrl: l.imageUrl,
      sku: l.sku,
      size: l.size,
      color: l.color,
      colorHex: l.colorHex,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      mrp: l.mrp,
      lineTotal: l.lineTotal,
      stockStatus: l.stockStatus,
      maxQuantity: l.maxQuantity,
      purchasable: l.purchasable,
      warnings: l.warnings,
    }
  })
  return { id: cart.id, items, itemCount: items.reduce((n, i) => n + i.quantity, 0), summary: summary(priced) }
}

function variantOrThrow(variantId: number) {
  const found = VARIANT_BY_ID.get(variantId)
  if (!found) throw notFound('VARIANT_NOT_FOUND', 'This product variant does not exist.')
  return found
}

/** Raising a quantity is checked against stock and the per-item maximum, exactly like the backend. */
function assertCanHold(db: DbState, variantId: number, resulting: number): void {
  const available = Math.max(0, db.stock[variantId] ?? 0)
  if (available <= 0) throw business('OUT_OF_STOCK', 'This item is out of stock.')
  if (resulting > available) throw business('INSUFFICIENT_STOCK', `Only ${available} left in stock.`)
  if (resulting > BUSINESS.maxQtyPerItem) throw business('MAX_QUANTITY_EXCEEDED', `You can buy at most ${BUSINESS.maxQtyPerItem} of this item.`)
}

const quantityError = () => invalid(fieldError('quantity', 'Quantity must be at least 1.'))
const validQuantity = (q: unknown): q is number => typeof q === 'number' && Number.isInteger(q) && q >= 1 && q <= 9999

export function addItem(db: DbState, userId: number, variantId: unknown, quantity: unknown): void {
  if (typeof variantId !== 'number') throw invalid(fieldError('variantId', 'variantId is required.'))
  if (!validQuantity(quantity)) throw quantityError()
  variantOrThrow(variantId)
  const cart = cartOf(db, userId)
  const existing = cart.items.find((i) => i.variantId === variantId)
  assertCanHold(db, variantId, (existing?.quantity ?? 0) + quantity)
  if (existing) existing.quantity += quantity
  else cart.items.push({ id: nextId(db, 'cartItem'), variantId, quantity })
}

export function setQuantity(db: DbState, userId: number, itemId: number, quantity: unknown): void {
  if (!validQuantity(quantity)) throw quantityError()
  const item = cartOf(db, userId).items.find((i) => i.id === itemId)
  if (!item) throw notFound('CART_ITEM_NOT_FOUND', 'Cart item not found.')
  if (quantity > item.quantity) assertCanHold(db, item.variantId, quantity)
  item.quantity = quantity
}

export function removeItem(db: DbState, userId: number, itemId: number): void {
  const cart = cartOf(db, userId)
  if (!cart.items.some((i) => i.id === itemId)) throw notFound('CART_ITEM_NOT_FOUND', 'Cart item not found.')
  cart.items = cart.items.filter((i) => i.id !== itemId)
  if (cart.items.length === 0) cart.couponCode = undefined
}

export function applyCoupon(db: DbState, userId: number, code: unknown): void {
  const cart = cartOf(db, userId)
  const text = typeof code === 'string' ? code.trim() : ''
  if (!text) throw business('COUPON_NOT_FOUND', 'Enter a coupon code.')
  const priced = priceLines(cart.items, { method: null, stock: db.stock })
  const def = validateCoupon(text, priced.subtotal, usageOf(db, userId)(text.toUpperCase()))
  cart.couponCode = def.code
}

export function clearCart(db: DbState, userId: number): void {
  const cart = cartOf(db, userId)
  cart.items = []
  cart.couponCode = undefined
}

/** Idempotent guest-cart merge: per variant `max(existing, guest)`, clamped to stock and the per-item maximum. */
export function mergeGuestCart(db: DbState, userId: number, items: unknown): MergeResult {
  if (!Array.isArray(items)) throw invalid(fieldError('items', 'items is required.'))
  if (items.length > 100) throw invalid(fieldError('items', 'At most 100 items can be merged.'))
  const requested = new Map<number, number>()
  for (const raw of items as { variantId?: unknown; quantity?: unknown }[]) {
    if (typeof raw?.variantId !== 'number' || typeof raw.quantity !== 'number' || raw.quantity < 1) {
      throw invalid(fieldError('items', 'Every item needs a variantId and a quantity of at least 1.'))
    }
    requested.set(raw.variantId, Math.max(requested.get(raw.variantId) ?? 0, raw.quantity))
  }
  const cart = cartOf(db, userId)
  const merged: MergeResult['merged'] = []
  const skipped: MergeResult['skipped'] = []
  for (const [variantId, wanted] of requested) {
    if (!VARIANT_BY_ID.has(variantId)) {
      skipped.push({ variantId, requestedQuantity: wanted, quantity: 0, reason: 'VARIANT_NOT_FOUND' })
      continue
    }
    const available = Math.max(0, db.stock[variantId] ?? 0)
    if (available <= 0) {
      skipped.push({ variantId, requestedQuantity: wanted, quantity: 0, reason: 'OUT_OF_STOCK' })
      continue
    }
    const existing = cart.items.find((i) => i.variantId === variantId)
    const target = Math.max(existing?.quantity ?? 0, wanted)
    const cap = Math.min(BUSINESS.maxQtyPerItem, 99)
    const quantity = Math.min(target, available, cap)
    const reason = quantity < target ? (available < cap ? 'INSUFFICIENT_STOCK' : 'MAX_QUANTITY_EXCEEDED') : undefined
    if (existing) existing.quantity = quantity
    else cart.items.push({ id: nextId(db, 'cartItem'), variantId, quantity })
    merged.push({ variantId, requestedQuantity: wanted, quantity, reason })
  }
  return { cart: cartDto(db, userId), merged, skipped }
}

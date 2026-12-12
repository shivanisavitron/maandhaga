/**
 * The single pricing implementation of the mock (PLAN section 5, mirrors the backend `PricingService`): used by the cart,
 * the checkout quote and checkout, so totals are always computed "server side" and never taken from the client.
 */
import type { AppliedCoupon, CartWarning, StockStatus } from '../types/cart'
import type { PaymentMethod } from '../types/checkout'
import { VARIANT_BY_ID } from './catalogData'
import { business } from './errors'

/** Business settings of PLAN section 4 (defaults), also published by the mock `GET /site/config`. */
export const BUSINESS = {
  freeThreshold: 1999,
  flatRate: 99,
  codEnabled: true,
  codFee: 49,
  codMaxOrderAmount: 10000,
  gstRatePercent: 5,
  maxQtyPerItem: 10,
  lowStockThreshold: 5,
  returnsWindowDays: 7,
}

export interface CouponDef {
  code: string
  description: string
  type: 'PERCENT' | 'FIXED'
  value: number
  maxDiscount?: number
  minOrderAmount: number
  startsAt?: string
  expiresAt?: string
  usageLimit?: number
  perUserLimit?: number
  active: boolean
}

/** Codes the demo accepts (shown in the demo bar). EXPIRED10 exists so the error path can be seen. */
export const COUPONS: CouponDef[] = [
  { code: 'SAVE10', description: '10% off (up to ₹500) on orders above ₹999', type: 'PERCENT', value: 10, maxDiscount: 500, minOrderAmount: 999, active: true },
  { code: 'WELCOME15', description: '15% off your first order (up to ₹750) on orders above ₹1,499', type: 'PERCENT', value: 15, maxDiscount: 750, minOrderAmount: 1499, perUserLimit: 1, active: true },
  { code: 'FLAT200', description: '₹200 off on orders above ₹1,499', type: 'FIXED', value: 200, minOrderAmount: 1499, active: true },
  { code: 'FESTIVE20', description: '20% off (up to ₹1,500) on orders above ₹4,999', type: 'PERCENT', value: 20, maxDiscount: 1500, minOrderAmount: 4999, active: true },
  { code: 'EXPIRED10', description: 'An expired coupon', type: 'PERCENT', value: 10, minOrderAmount: 0, expiresAt: '2026-01-31T18:29:59Z', active: true },
]

/** HALF_UP to 2 decimals (MoneyUtil). */
export function money(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export interface CouponUsage {
  total: number
  byUser: number
}

/** Validates a code against the current subtotal; throws a 422 `COUPON_*` business error. */
export function validateCoupon(code: string, subtotal: number, usage: CouponUsage, now = Date.now()): CouponDef {
  const def = COUPONS.find((c) => c.code === code.trim().toUpperCase())
  if (!def) throw business('COUPON_NOT_FOUND', 'This coupon code is not valid.')
  if (!def.active) throw business('COUPON_INACTIVE', 'This coupon is not active.')
  if (def.startsAt && Date.parse(def.startsAt) > now) throw business('COUPON_NOT_STARTED', 'This coupon is not active yet.')
  if (def.expiresAt && Date.parse(def.expiresAt) < now) throw business('COUPON_EXPIRED', 'This coupon has expired')
  if (subtotal < def.minOrderAmount) throw business('COUPON_MIN_ORDER', `Add items worth ${inr(def.minOrderAmount)} or more to use this coupon.`)
  if (def.usageLimit !== undefined && usage.total >= def.usageLimit) throw business('COUPON_LIMIT_REACHED', 'This coupon has been fully redeemed.')
  if (def.perUserLimit !== undefined && usage.byUser >= def.perUserLimit) throw business('COUPON_USER_LIMIT_REACHED', 'You have already used this coupon.')
  return def
}

function couponDiscount(def: CouponDef, subtotal: number): number {
  let discount = def.type === 'PERCENT' ? money((subtotal * def.value) / 100) : Math.min(def.value, subtotal)
  if (def.type === 'PERCENT' && def.maxDiscount !== undefined) discount = Math.min(discount, def.maxDiscount)
  return money(Math.max(0, Math.min(discount, subtotal)))
}

export interface PricedLine {
  variantId: number
  productId: number
  productName: string
  slug: string
  imageUrl?: string
  sku: string
  size: string
  color: string
  colorHex: string
  quantity: number
  unitPrice: number
  mrp: number
  lineTotal: number
  stockStatus: StockStatus
  available: number
  maxQuantity: number
  purchasable: boolean
  warnings: CartWarning[]
}

export interface Pricing {
  lines: PricedLine[]
  subtotal: number
  discount: number
  shipping: number
  codFee: number
  taxIncluded: number
  total: number
  coupon?: AppliedCoupon
  /** Total if the customer picked COD (discounted + shipping + COD fee): for the COD limit check and payment options. */
  totalWithCodFee: number
  freeShippingThreshold: number
  amountToFreeShipping: number
  hasIssues: boolean
}

export interface PriceOptions {
  couponCode?: string
  method: PaymentMethod | null
  /** Live stock per variant id (the mock database). */
  stock: Record<number, number>
  usageOf?: (code: string) => CouponUsage
  /** Strict (checkout): an unusable coupon throws. Lenient (cart view): reported as `coupon.valid = false`. */
  strict?: boolean
}

export interface PriceLine {
  variantId: number
  quantity: number
}

export function priceLines(input: PriceLine[], opts: PriceOptions): Pricing {
  const lines: PricedLine[] = input.flatMap((l) => {
    const found = VARIANT_BY_ID.get(l.variantId)
    if (!found) return []
    const { product, variant } = found
    const available = Math.max(0, opts.stock[variant.id] ?? 0)
    const unitPrice = variant.priceOverride ?? product.salePrice
    const warnings: CartWarning[] = []
    if (available <= 0) warnings.push({ code: 'OUT_OF_STOCK', message: 'This item is out of stock.' })
    else if (l.quantity > available) warnings.push({ code: 'INSUFFICIENT_STOCK', message: `Only ${available} left in stock.` })
    else if (l.quantity > BUSINESS.maxQtyPerItem) warnings.push({ code: 'MAX_QUANTITY_EXCEEDED', message: `You can buy at most ${BUSINESS.maxQtyPerItem} of this item.` })
    const purchasable = available > 0
    return [
      {
        variantId: variant.id,
        productId: product.id,
        productName: product.name,
        slug: product.slug,
        imageUrl: product.images[0]?.url,
        sku: variant.sku,
        size: variant.sizeLabel,
        color: variant.colorName,
        colorHex: variant.colorHex,
        quantity: l.quantity,
        unitPrice,
        mrp: product.mrp,
        lineTotal: purchasable ? money(unitPrice * l.quantity) : 0,
        stockStatus: available <= 0 ? 'OUT_OF_STOCK' : available <= BUSINESS.lowStockThreshold ? 'LOW_STOCK' : 'IN_STOCK',
        available,
        maxQuantity: Math.min(available, BUSINESS.maxQtyPerItem),
        purchasable,
        warnings,
      } satisfies PricedLine,
    ]
  })

  const subtotal = money(lines.reduce((sum, l) => sum + l.lineTotal, 0))
  let discount = 0
  let coupon: AppliedCoupon | undefined
  if (opts.couponCode) {
    try {
      const def = validateCoupon(opts.couponCode, subtotal, opts.usageOf?.(opts.couponCode.toUpperCase()) ?? { total: 0, byUser: 0 })
      discount = couponDiscount(def, subtotal)
      coupon = { couponId: COUPONS.indexOf(def) + 1, code: def.code, description: def.description, type: def.type, value: def.value, discountAmount: discount, valid: true }
    } catch (e) {
      if (opts.strict) throw e
      const err = e as { code?: string; message?: string }
      coupon = { code: opts.couponCode.toUpperCase(), discountAmount: 0, valid: false, reasonCode: err.code, reasonMessage: err.message }
    }
  }

  const discounted = money(subtotal - discount)
  const shipping = subtotal > 0 ? (discounted >= BUSINESS.freeThreshold ? 0 : BUSINESS.flatRate) : 0
  const codFee = opts.method === 'COD' && subtotal > 0 ? BUSINESS.codFee : 0
  const total = money(discounted + shipping + codFee)
  return {
    lines,
    subtotal,
    discount,
    shipping,
    codFee,
    taxIncluded: subtotal > 0 ? money((discounted * BUSINESS.gstRatePercent) / (100 + BUSINESS.gstRatePercent)) : 0,
    total,
    coupon,
    totalWithCodFee: subtotal > 0 ? money(discounted + shipping + BUSINESS.codFee) : 0,
    freeShippingThreshold: BUSINESS.freeThreshold,
    amountToFreeShipping: subtotal > 0 ? money(Math.max(0, BUSINESS.freeThreshold - discounted)) : 0,
    hasIssues: lines.some((l) => l.warnings.length > 0),
  }
}

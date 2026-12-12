/** Cart + wishlist DTOs (docs/api/cart.md). */
import type { ProductCardData } from './catalog'

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'UNAVAILABLE'

export interface CartWarning {
  code: string
  message: string
}

export interface CartItem {
  id: number
  variantId: number
  productId: number
  productName: string
  slug: string
  imageUrl?: string
  sku: string
  size?: string
  color?: string
  colorHex?: string
  quantity: number
  unitPrice: number
  mrp: number
  lineTotal: number
  stockStatus: StockStatus
  maxQuantity: number
  purchasable: boolean
  warnings: CartWarning[]
}

export interface AppliedCoupon {
  couponId?: number
  code: string
  description?: string
  type?: 'PERCENT' | 'FIXED'
  value?: number
  discountAmount: number
  valid: boolean
  reasonCode?: string
  reasonMessage?: string
}

export interface CartSummary {
  subtotal: number
  discount: number
  shipping: number
  codFee: number
  taxIncluded: number
  total: number
  freeShippingThreshold: number
  amountToFreeShipping: number
  coupon?: AppliedCoupon
  hasIssues: boolean
}

export interface Cart {
  id?: number
  items: CartItem[]
  itemCount: number
  summary: CartSummary
}

export interface MergeLine {
  variantId: number
  requestedQuantity: number
  quantity: number
  reason?: string
}

export interface MergeResult {
  cart: Cart
  merged: MergeLine[]
  skipped: MergeLine[]
}

export interface Wishlist {
  items: ProductCardData[]
  count: number
}

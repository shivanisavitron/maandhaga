/** Checkout, quote and order DTOs (docs/api/orders.md) plus the address DTO of docs/api/auth.md. Null fields are omitted by the server. */
import type { AppliedCoupon, CartWarning } from './cart'

export type PaymentMethod = 'COD' | 'ONLINE'
export type AddressType = 'HOME' | 'WORK' | 'OTHER'

export interface Address {
  id: number
  fullName: string
  phone: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  state: string
  pincode: string
  type: AddressType
  isDefault: boolean
}

/** `AddressRequest`: the same fields without `id`. */
export interface AddressInput {
  fullName: string
  phone: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  state: string
  pincode: string
  type: AddressType
  isDefault: boolean
}

export interface QuoteItem {
  variantId: number
  productId: number
  productName: string
  productSlug: string
  sku: string
  size?: string
  color?: string
  imageUrl?: string
  unitPrice: number
  mrp: number
  quantity: number
  lineTotal: number
  purchasable: boolean
  warnings: CartWarning[]
}

export interface Blocker {
  code: string
  message: string
}

export interface PaymentOption {
  method: PaymentMethod
  label: string
  available: boolean
  fee?: number
  maxOrderAmount?: number
  reasonCode?: string
  reasonMessage?: string
}

export interface Quote {
  items: QuoteItem[]
  itemCount: number
  subtotal: number
  discount: number
  shipping: number
  codFee: number
  taxIncluded: number
  total: number
  coupon?: AppliedCoupon
  paymentMethod: PaymentMethod
  freeShippingThreshold: number
  amountToFreeShipping: number
  hasIssues: boolean
  canPlaceOrder: boolean
  blockers: Blocker[]
  paymentOptions: PaymentOption[]
}

export interface QuoteRequest {
  addressId?: number
  paymentMethod?: PaymentMethod
}

export interface CheckoutRequest {
  addressId: number
  paymentMethod: PaymentMethod
  customerNote?: string
}

export interface OrderItem {
  id: number
  variantId: number
  productId: number
  productName: string
  productSlug: string
  sku: string
  size?: string
  color?: string
  imageUrl?: string
  unitPrice: number
  mrp: number
  quantity: number
  lineTotal: number
}

export interface ShippingAddress {
  fullName: string
  phone: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  state: string
  pincode: string
}

export interface Order {
  id: number
  orderNumber: string
  status: string
  paymentMethod: PaymentMethod
  paymentStatus: string
  subtotal: number
  discount: number
  shipping: number
  codFee: number
  taxIncluded: number
  total: number
  couponCode?: string
  itemCount: number
  items: OrderItem[]
  shippingAddress: ShippingAddress
  customerEmail: string
  customerPhone?: string
  customerNote?: string
  placedAt: string
  canCancel: boolean
}

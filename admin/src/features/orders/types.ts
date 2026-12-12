/** Contract types of docs/api/orders.md (fields whose value is null are omitted by the API, so they are optional). */

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PLACED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURN_REQUESTED'
  | 'RETURNED'
  | 'REFUNDED'
  | 'PAYMENT_FAILED'
  | 'EXPIRED'

export type PaymentMethod = 'COD' | 'ONLINE'

export type PaymentStatus = 'CREATED' | 'COD_PENDING' | 'COD_COLLECTED' | 'CAPTURED' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED' | 'PARTIALLY_REFUNDED'

export interface AdminOrderRow {
  id: number
  orderNumber: string
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  total: number
  itemCount: number
  customerName?: string
  customerEmail?: string
  customerPhone?: string
  placedAt: string
}

export interface OrderItem {
  id: number
  variantId?: number
  productId?: number
  productName: string
  productSlug?: string
  sku?: string
  size?: string
  color?: string
  imageUrl?: string
  unitPrice: number
  mrp?: number
  quantity: number
  lineTotal: number
}

export interface ShippingAddress {
  fullName: string
  phone?: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  state: string
  pincode: string
}

export interface Shipment {
  id: number
  courier: string
  trackingNumber?: string
  trackingUrl?: string
  status?: string
  shippedAt?: string
  deliveredAt?: string
}

export interface Order {
  id: number
  orderNumber: string
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  subtotal: number
  discount: number
  shipping: number
  codFee: number
  taxIncluded?: number
  total: number
  couponCode?: string
  itemCount: number
  items: OrderItem[]
  shippingAddress: ShippingAddress
  customerEmail?: string
  customerPhone?: string
  customerNote?: string
  placedAt: string
  confirmedAt?: string
  shippedAt?: string
  deliveredAt?: string
  cancelledAt?: string
  cancelReason?: string
  canCancel?: boolean
  shipment?: Shipment
}

export interface OrderHistoryEntry {
  id: number
  fromStatus?: OrderStatus
  toStatus: OrderStatus
  note?: string
  actorUserId?: number
  actorName?: string
  at: string
}

export interface AdminOrder {
  order: Order
  customer: { id: number; name: string; email: string; phone?: string }
  payment?: {
    id: number
    provider: string
    method?: string
    amount: number
    currency: string
    status: PaymentStatus
    failureReason?: string
    capturedAt?: string
  }
  history: OrderHistoryEntry[]
  shipments: Shipment[]
  allowedNextStatuses: OrderStatus[]
}

export interface OrderListParams {
  q?: string
  status?: OrderStatus | ''
  from?: string
  to?: string
  page: number
  size: number
}

export interface ShipmentInput {
  courier: string
  trackingNumber?: string
  trackingUrl?: string
}

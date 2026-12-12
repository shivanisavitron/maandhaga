import type { Order } from '../../types/checkout'

/** Shipment of an order (docs/api/orders.md). Fields whose value is null are omitted by the server. */
export interface Shipment {
  id: number
  courier: string
  trackingNumber?: string
  trackingUrl?: string
  status: string
  shippedAt?: string
  deliveredAt?: string
}

/** `GET /orders/{orderNumber}`: the checkout `Order` plus the lifecycle fields that appear once they are set. */
export interface OrderDetail extends Order {
  confirmedAt?: string
  shippedAt?: string
  deliveredAt?: string
  cancelledAt?: string
  cancelReason?: string
  shipment?: Shipment
}

export interface OrderPreviewLine {
  productName: string
  size?: string
  color?: string
  imageUrl?: string
  quantity: number
}

/** Row of `GET /orders`. */
export interface OrderSummary {
  id: number
  orderNumber: string
  status: string
  paymentMethod: string
  paymentStatus: string
  total: number
  itemCount: number
  preview: OrderPreviewLine[]
  placedAt: string
  canCancel: boolean
}

export interface TrackingEntry {
  fromStatus?: string
  toStatus: string
  note?: string
  at: string
}

/** `GET /orders/{orderNumber}/tracking`. */
export interface Tracking {
  orderNumber: string
  status: string
  paymentStatus: string
  placedAt: string
  deliveredAt?: string
  history: TrackingEntry[]
  shipment?: Shipment
}

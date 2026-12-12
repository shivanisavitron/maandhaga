/** Contract types of docs/api/adminops.md (Customers). Null fields are omitted by the API. */
import type { OrderStatus, PaymentMethod, PaymentStatus } from '../orders/types'

export type CustomerStatus = 'ACTIVE' | 'BLOCKED'

export interface CustomerListItem {
  id: number
  name: string
  email: string
  phone?: string
  status: CustomerStatus
  emailVerified: boolean
  lastLoginAt?: string
  createdAt: string
  orderCount: number
  lifetimeValue: number
  lastOrderAt?: string
}

export interface CustomerAddress {
  id: number
  fullName: string
  phone?: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  state: string
  pincode: string
  type?: 'HOME' | 'WORK' | 'OTHER'
  isDefault?: boolean
}

export interface CustomerDetail extends CustomerListItem {
  addresses: CustomerAddress[]
  lastOrder?: {
    id: number
    orderNumber: string
    status: OrderStatus
    paymentMethod: PaymentMethod
    paymentStatus: PaymentStatus
    totalAmount: number
    itemCount: number
    placedAt: string
  }
}

export interface CustomerOrder {
  id: number
  orderNumber: string
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  totalAmount: number
  itemCount: number
  placedAt: string
  deliveredAt?: string
}

export interface CustomerListParams {
  q?: string
  status?: CustomerStatus | ''
  /** `name,asc`, `lastLoginAt,desc`, ... */
  sort?: string
  page: number
  size: number
}

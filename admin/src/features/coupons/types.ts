/** Contract types of docs/api/cart.md (Admin coupons). Null fields are omitted by the API. */

export type CouponType = 'PERCENT' | 'FIXED'
export type CouponStatus = 'ACTIVE' | 'DISABLED' | 'SCHEDULED' | 'EXPIRED' | 'EXHAUSTED'

export interface AdminCoupon {
  id: number
  code: string
  description?: string
  type: CouponType
  value: number
  maxDiscount?: number
  minOrderAmount?: number
  startsAt?: string
  expiresAt?: string
  usageLimit?: number
  perUserLimit?: number
  usedCount: number
  enabled: boolean
  status: CouponStatus
  createdAt: string
  updatedAt: string
}

/** Body of POST and PUT /admin/coupons (PUT replaces everything, so every field is sent). */
export interface CouponRequest {
  code: string
  description: string | null
  type: CouponType
  value: number
  maxDiscount: number | null
  minOrderAmount: number
  startsAt: string | null
  expiresAt: string | null
  usageLimit: number | null
  perUserLimit: number | null
  enabled: boolean
}

export interface CouponListParams {
  q?: string
  enabled?: boolean
  page: number
  size: number
}

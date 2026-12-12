import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { AdminCoupon, CouponListParams, CouponRequest } from './types'

export const couponsApi = {
  list: (p: CouponListParams, signal?: AbortSignal) =>
    api.get<PageResponse<AdminCoupon>>('/admin/coupons', cleanParams({ q: p.q?.trim(), enabled: p.enabled, page: p.page, size: p.size }), signal),
  get: (id: number, signal?: AbortSignal) => api.get<AdminCoupon>(`/admin/coupons/${id}`, undefined, signal),
  create: (input: CouponRequest) => api.post<AdminCoupon>('/admin/coupons', input),
  update: (id: number, input: CouponRequest) => api.put<AdminCoupon>(`/admin/coupons/${id}`, input),
  setEnabled: (id: number, enabled: boolean) => api.patch<AdminCoupon>(`/admin/coupons/${id}/enabled`, { enabled }),
  /** 409 COUPON_IN_USE when the coupon was ever used (disable it instead). */
  remove: (id: number) => api.delete<null>(`/admin/coupons/${id}`),
}

import { api, cleanParams } from '../../api/client'
import type { PageResponse } from '../../types/api'
import type { AdminReview, ModerationStatus, ReviewStatus } from './types'

export const reviewsApi = {
  list: (p: { status?: ReviewStatus | ''; page: number; size: number }, signal?: AbortSignal) =>
    api.get<PageResponse<AdminReview>>('/admin/reviews', cleanParams({ status: p.status, page: p.page, size: p.size }), signal),
  moderate: (id: number, status: ModerationStatus) => api.patch<AdminReview>(`/admin/reviews/${id}`, { status }),
  remove: (id: number) => api.delete<null>(`/admin/reviews/${id}`),
}

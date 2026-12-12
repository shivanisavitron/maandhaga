import { api } from '../../api/client'

/** docs/api/cms.md, Testimonials. */
export interface Testimonial {
  id: number
  customerName: string
  location?: string
  quote: string
  rating: number
  avatarUrl?: string
  sortOrder: number
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface TestimonialRequest {
  customerName: string
  location: string | null
  quote: string
  rating: number
  avatarUrl: string | null
  sortOrder?: number | null
  active: boolean
}

export const testimonialsApi = {
  list: (signal?: AbortSignal) => api.get<Testimonial[]>('/admin/cms/testimonials', undefined, signal),
  create: (input: TestimonialRequest) => api.post<Testimonial>('/admin/cms/testimonials', input),
  update: (id: number, input: TestimonialRequest) => api.put<Testimonial>(`/admin/cms/testimonials/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/cms/testimonials/${id}`),
  reorder: (ids: number[]) => api.put<Testimonial[]>('/admin/cms/testimonials/reorder', { ids }),
}

export function requestFrom(t: Testimonial, overrides: Partial<TestimonialRequest> = {}): TestimonialRequest {
  return {
    customerName: t.customerName,
    location: t.location ?? null,
    quote: t.quote,
    rating: t.rating,
    avatarUrl: t.avatarUrl ?? null,
    sortOrder: null,
    active: t.active,
    ...overrides,
  }
}

export interface TestimonialForm {
  customerName: string
  location: string
  quote: string
  rating: string
  avatarUrl: string
  active: boolean
}

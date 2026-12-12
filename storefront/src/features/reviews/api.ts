import { api } from '../../api/client'
import type { Review } from '../../types/catalog'

export interface ReviewBody {
  rating: number
  title?: string
  body?: string
}

/** `POST /products/{id}/reviews` (docs/api/catalog.md): `{id}` is the numeric product id. The review starts as PENDING. */
export const reviewsApi = {
  create: (productId: number, body: ReviewBody) => api.post<Review>(`/products/${productId}/reviews`, body),
}

import { z } from 'zod'
import type { ReviewBody } from './api'

export const MAX_TITLE = 150
export const MAX_BODY = 2000

/** `rating` is 0 until the customer picks a star; the server needs 1-5, title at most 150 and body at most 2000 characters. */
export const reviewSchema = z.object({
  rating: z.number().int().min(1, 'Choose a rating from 1 to 5 stars').max(5, 'Choose a rating from 1 to 5 stars'),
  title: z.string().trim().max(MAX_TITLE, `Keep the title under ${MAX_TITLE} characters`),
  body: z.string().trim().max(MAX_BODY, `Keep your review under ${MAX_BODY} characters`),
})
export type ReviewFormValues = z.infer<typeof reviewSchema>

export function toReviewBody(values: ReviewFormValues): ReviewBody {
  return { rating: values.rating, title: values.title.trim() || undefined, body: values.body.trim() || undefined }
}

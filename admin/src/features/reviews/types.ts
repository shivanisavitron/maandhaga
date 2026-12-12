/** Contract types of docs/api/adminops.md (Reviews moderation). */

export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface AdminReview {
  id: number
  rating: number
  title?: string
  body?: string
  status: ReviewStatus
  verifiedPurchase: boolean
  createdAt: string
  updatedAt: string
  product: { id: number; name: string; slug: string }
  reviewer: { id: number; name: string; email: string }
}

/** Moderators can only approve or reject; PATCH to PENDING is a 400. */
export type ModerationStatus = 'APPROVED' | 'REJECTED'

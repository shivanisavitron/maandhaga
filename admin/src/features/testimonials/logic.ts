import { blankToNull, mediaUrlError } from '../settings/shared/validators'
import type { Testimonial, TestimonialForm, TestimonialRequest } from './api'

export type TestimonialErrors = Partial<Record<keyof TestimonialForm, string>>

export const emptyTestimonial: TestimonialForm = { customerName: '', location: '', quote: '', rating: '5', avatarUrl: '', active: true }

export function formFrom(t: Testimonial): TestimonialForm {
  return { customerName: t.customerName, location: t.location ?? '', quote: t.quote, rating: String(t.rating), avatarUrl: t.avatarUrl ?? '', active: t.active }
}

export function validateTestimonial(f: TestimonialForm): TestimonialErrors {
  const e: TestimonialErrors = {}
  if (!f.customerName.trim()) e.customerName = 'Name is required'
  else if (f.customerName.trim().length > 120) e.customerName = 'At most 120 characters'
  if (f.location.trim().length > 120) e.location = 'At most 120 characters'
  if (!f.quote.trim()) e.quote = 'The quote is required'
  else if (f.quote.trim().length > 1000) e.quote = 'At most 1000 characters'
  const r = Number(f.rating)
  if (!Number.isInteger(r) || r < 1 || r > 5) e.rating = 'Choose a rating from 1 to 5'
  const m = mediaUrlError(f.avatarUrl)
  if (m) e.avatarUrl = m
  return e
}

export function toRequest(f: TestimonialForm): TestimonialRequest {
  return {
    customerName: f.customerName.trim(),
    location: blankToNull(f.location),
    quote: f.quote.trim(),
    rating: Number(f.rating),
    avatarUrl: blankToNull(f.avatarUrl),
    sortOrder: null,
    active: f.active,
  }
}

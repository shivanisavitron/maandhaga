/** Small helpers shared by the mock handlers. */
import type { FieldError } from '../types/api'
import { invalid } from './errors'

/** "Accessories & Jewellery" -> "accessories-jewellery" (blank -> "item"), like SlugUtil. */
export function slugify(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'item'
}

/** Appends -2, -3, ... until `taken` says the slug is free. */
export function uniqueSlug(base: string, taken: (slug: string) => boolean): string {
  let slug = base
  for (let n = 2; taken(slug); n++) slug = `${base}-${n}`
  return slug
}

export function randomHex(length: number): string {
  let out = ''
  while (out.length < length) out += Math.floor(Math.random() * 16).toString(16)
  return out
}

/** Collects field errors and throws one 400 VALIDATION_FAILED at the end. */
export class Checks {
  errors: FieldError[] = []

  add(field: string, message: string): void {
    if (!this.errors.some((e) => e.field === field)) this.errors.push({ field, message })
  }

  /** Required text with an optional max length; returns the trimmed value. */
  text(body: object, field: string, opts: { required?: boolean; max?: number } = {}): string {
    const raw = (body as Record<string, unknown>)[field]
    const value = typeof raw === 'string' ? raw.trim() : ''
    if (opts.required && value === '') this.add(field, 'must not be blank')
    else if (opts.max !== undefined && value.length > opts.max) this.add(field, `size must be at most ${opts.max}`)
    return value
  }

  throwIfAny(): void {
    if (this.errors.length > 0) throw invalid(...this.errors)
  }
}

export const blankToUndefined = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined)

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Stable ascending sort by one or more keys. */
export function by<T>(...keys: ((row: T) => string | number)[]): (a: T, b: T) => number {
  return (a, b) => {
    for (const key of keys) {
      const x = key(a)
      const y = key(b)
      if (x < y) return -1
      if (x > y) return 1
    }
    return 0
  }
}

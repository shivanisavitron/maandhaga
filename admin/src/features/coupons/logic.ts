import type { BadgeTone } from '../../components/common/StatusBadge'
import type { AdminCoupon, CouponRequest, CouponStatus, CouponType } from './types'

/** Form state: everything is text so inline validation can explain what is wrong. */
export interface CouponForm {
  code: string
  description: string
  type: CouponType
  value: string
  maxDiscount: string
  minOrderAmount: string
  startsAt: string
  expiresAt: string
  usageLimit: string
  perUserLimit: string
  enabled: boolean
}

export type CouponFormErrors = Partial<Record<keyof CouponForm, string>>

export const emptyCouponForm: CouponForm = {
  code: '',
  description: '',
  type: 'PERCENT',
  value: '',
  maxDiscount: '',
  minOrderAmount: '',
  startsAt: '',
  expiresAt: '',
  usageLimit: '',
  perUserLimit: '',
  enabled: true,
}

const pad = (n: number) => String(n).padStart(2, '0')

/** ISO instant -> value of an `<input type="datetime-local">` in the browser's time zone. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** `datetime-local` value (browser time zone) -> ISO instant, or null when empty/invalid. */
export function localInputToIso(value: string): string | null {
  if (!value.trim()) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function num(text: string): number | null {
  const t = text.trim().replace(/,/g, '')
  if (t === '') return null
  return Number(t)
}

const MONEY = /^\d+(\.\d{1,2})?$/

export function couponToForm(c: AdminCoupon): CouponForm {
  return {
    code: c.code,
    description: c.description ?? '',
    type: c.type,
    value: String(c.value),
    maxDiscount: c.maxDiscount !== undefined ? String(c.maxDiscount) : '',
    minOrderAmount: c.minOrderAmount !== undefined && c.minOrderAmount > 0 ? String(c.minOrderAmount) : '',
    startsAt: isoToLocalInput(c.startsAt),
    expiresAt: isoToLocalInput(c.expiresAt),
    usageLimit: c.usageLimit !== undefined ? String(c.usageLimit) : '',
    perUserLimit: c.perUserLimit !== undefined ? String(c.perUserLimit) : '',
    enabled: c.enabled,
  }
}

export function validateCoupon(f: CouponForm): CouponFormErrors {
  const e: CouponFormErrors = {}
  const code = f.code.trim()
  if (!code) e.code = 'Enter a coupon code.'
  else if (!/^[A-Za-z0-9_-]{3,40}$/.test(code)) e.code = 'Use 3 to 40 letters, digits, hyphens or underscores.'

  if (f.description.trim().length > 255) e.description = 'The description must be at most 255 characters.'

  const valueText = f.value.trim().replace(/,/g, '')
  if (!valueText) e.value = f.type === 'PERCENT' ? 'Enter the discount percentage.' : 'Enter the discount amount.'
  else if (!MONEY.test(valueText) || Number(valueText) <= 0) e.value = 'Enter a number above 0 with at most 2 decimals.'
  else if (f.type === 'PERCENT' && (Number(valueText) < 1 || Number(valueText) > 100)) e.value = 'A percentage must be between 1 and 100.'

  if (f.type === 'PERCENT' && f.maxDiscount.trim()) {
    const t = f.maxDiscount.trim().replace(/,/g, '')
    if (!MONEY.test(t) || Number(t) <= 0) e.maxDiscount = 'Enter an amount above 0 with at most 2 decimals, or leave it empty.'
  }

  if (f.minOrderAmount.trim()) {
    const t = f.minOrderAmount.trim().replace(/,/g, '')
    if (!MONEY.test(t)) e.minOrderAmount = 'Enter 0 or more with at most 2 decimals, or leave it empty.'
  }

  for (const key of ['usageLimit', 'perUserLimit'] as const) {
    const t = f[key].trim()
    if (t && (!/^\d+$/.test(t) || Number(t) < 1)) e[key] = 'Enter a whole number of 1 or more, or leave it empty for unlimited.'
  }

  const starts = localInputToIso(f.startsAt)
  const expires = localInputToIso(f.expiresAt)
  if (f.startsAt.trim() && !starts) e.startsAt = 'Enter a valid date and time.'
  if (f.expiresAt.trim() && !expires) e.expiresAt = 'Enter a valid date and time.'
  if (starts && expires && new Date(expires) <= new Date(starts)) e.expiresAt = 'The expiry must be after the start.'
  return e
}

/** Only call with a form that passed `validateCoupon`. Max discount is dropped for FIXED coupons. */
export function couponRequest(f: CouponForm): CouponRequest {
  return {
    code: f.code.trim().toUpperCase(),
    description: f.description.trim() || null,
    type: f.type,
    value: num(f.value) ?? 0,
    maxDiscount: f.type === 'PERCENT' ? num(f.maxDiscount) : null,
    minOrderAmount: num(f.minOrderAmount) ?? 0,
    startsAt: localInputToIso(f.startsAt),
    expiresAt: localInputToIso(f.expiresAt),
    usageLimit: f.usageLimit.trim() ? Number(f.usageLimit.trim()) : null,
    perUserLimit: f.perUserLimit.trim() ? Number(f.perUserLimit.trim()) : null,
    enabled: f.enabled,
  }
}

export const COUPON_STATUS_TONE: Record<CouponStatus, BadgeTone> = {
  ACTIVE: 'success',
  SCHEDULED: 'info',
  EXHAUSTED: 'warning',
  EXPIRED: 'neutral',
  DISABLED: 'neutral',
}

export function couponValueLabel(c: Pick<AdminCoupon, 'type' | 'value' | 'maxDiscount'>, money: (n: number) => string): string {
  if (c.type === 'FIXED') return `${money(c.value)} off`
  const pct = String(c.value)
  return c.maxDiscount !== undefined ? `${pct}% off, up to ${money(c.maxDiscount)}` : `${pct}% off`
}

export function usageLabel(c: Pick<AdminCoupon, 'usedCount' | 'usageLimit'>): string {
  return c.usageLimit !== undefined ? `${c.usedCount} / ${c.usageLimit}` : `${c.usedCount} / unlimited`
}

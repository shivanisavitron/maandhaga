/** Input rules the backend enforces (docs/common.md `@IndianPhone`, `@IndianPincode`, `@StrongPassword`), with field errors. */
import type { FieldError } from '../types/api'
import type { AddressType } from '../types/checkout'
import { fieldError } from './errors'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const WEAK_PASSWORD = 'Password must be 8-72 characters with an upper-case letter, a lower-case letter and a digit.'

export const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function normalizeEmail(v: unknown): string {
  return str(v).toLowerCase()
}

export function isEmail(v: string): boolean {
  return EMAIL.test(v)
}

/** Bare 10 digits for a valid Indian mobile number (accepts +91 / 91 / 0 prefixes, spaces and dashes), else null. */
export function normalizePhone(v: unknown): string | null {
  const digits = str(v).replace(/[\s-]/g, '')
  const bare = digits.replace(/^(\+91|91|0)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(bare) ? bare : null
}

export function isStrongPassword(v: unknown): boolean {
  return typeof v === 'string' && v.length >= 8 && v.length <= 72 && /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v)
}

export interface AddressFields {
  fullName: string
  phone: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  state: string
  pincode: string
  type?: AddressType
  isDefault?: boolean
}

/** Validates an address body; returns the cleaned fields or the list of field errors. */
export function parseAddress(raw: Record<string, unknown>): { value?: AddressFields; errors: FieldError[] } {
  const errors: FieldError[] = []
  const fullName = str(raw.fullName)
  const line1 = str(raw.line1)
  const city = str(raw.city)
  const state = str(raw.state)
  const pincode = str(raw.pincode)
  const phone = normalizePhone(raw.phone)
  if (!fullName) errors.push(fieldError('fullName', 'Full name is required'))
  if (!str(raw.phone)) errors.push(fieldError('phone', 'Phone number is required'))
  else if (!phone) errors.push(fieldError('phone', 'Enter a valid 10-digit Indian mobile number'))
  if (!line1) errors.push(fieldError('line1', 'Address line 1 is required'))
  if (!city) errors.push(fieldError('city', 'City is required'))
  if (!state) errors.push(fieldError('state', 'State is required'))
  if (!pincode) errors.push(fieldError('pincode', 'PIN code is required'))
  else if (!/^[1-9]\d{5}$/.test(pincode)) errors.push(fieldError('pincode', 'Enter a valid 6-digit PIN code'))
  const type = raw.type === 'HOME' || raw.type === 'WORK' || raw.type === 'OTHER' ? raw.type : undefined
  if (raw.type !== undefined && raw.type !== null && !type) errors.push(fieldError('type', 'Type must be HOME, WORK or OTHER'))
  if (errors.length > 0) return { errors }
  return {
    errors,
    value: {
      fullName,
      phone: phone!,
      line1,
      line2: str(raw.line2) || undefined,
      landmark: str(raw.landmark) || undefined,
      city,
      state,
      pincode,
      type,
      isDefault: typeof raw.isDefault === 'boolean' ? raw.isDefault : undefined,
    },
  }
}

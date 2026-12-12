import { z } from 'zod'
import type { AddressInput } from '../../types/checkout'
import { INDIAN_STATES } from './indianStates'

/** Bare 10 digits of an Indian mobile number: drops spaces, dashes and a leading +91 / 91 / 0. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/[\s\-().]/g, '')
  if (/^\+91\d{10}$/.test(digits)) return digits.slice(3)
  if (/^91\d{10}$/.test(digits)) return digits.slice(2)
  if (/^0\d{10}$/.test(digits)) return digits.slice(1)
  return digits
}

/** Indian mobile numbers start with 6-9 and have 10 digits. */
export function isValidIndianPhone(raw: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizePhone(raw))
}

/** Indian PIN code: 6 digits, the first one is never 0. */
export function isValidPincode(raw: string): boolean {
  return /^[1-9]\d{5}$/.test(raw.trim())
}

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the recipient name').max(100, 'Name is too long'),
  phone: z.string().trim().min(1, 'Enter a mobile number').refine(isValidIndianPhone, 'Enter a valid 10-digit Indian mobile number'),
  line1: z.string().trim().min(3, 'Enter the house number and street').max(200, 'Address line is too long'),
  line2: z.string().trim().max(200, 'Address line is too long'),
  landmark: z.string().trim().max(150, 'Landmark is too long'),
  city: z.string().trim().min(2, 'Enter the city').max(100, 'City name is too long'),
  state: z.string().min(1, 'Select a state').refine((s) => INDIAN_STATES.includes(s), 'Select a state from the list'),
  pincode: z.string().trim().min(1, 'Enter the PIN code').refine(isValidPincode, 'Enter a valid 6-digit PIN code'),
  type: z.enum(['HOME', 'WORK', 'OTHER']),
  isDefault: z.boolean(),
})

export type AddressFormValues = z.infer<typeof addressSchema>

/** The `POST /me/addresses` body for validated form values (trimmed, bare phone digits, optional lines omitted). */
export function toAddressInput(values: AddressFormValues): AddressInput {
  return {
    fullName: values.fullName.trim(),
    phone: normalizePhone(values.phone),
    line1: values.line1.trim(),
    line2: values.line2.trim() || undefined,
    landmark: values.landmark.trim() || undefined,
    city: values.city.trim(),
    state: values.state,
    pincode: values.pincode.trim(),
    type: values.type,
    isDefault: values.isDefault,
  }
}

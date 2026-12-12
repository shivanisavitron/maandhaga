import { z } from 'zod'

/** Server rule (docs/api/auth.md): 8-72 characters with an upper-case letter, a lower-case letter and a digit. */
export const passwordSchema = z
  .string()
  .min(1, 'Enter a password')
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .refine((v) => /[A-Z]/.test(v), 'Include an upper-case letter')
  .refine((v) => /[a-z]/.test(v), 'Include a lower-case letter')
  .refine((v) => /\d/.test(v), 'Include a number')

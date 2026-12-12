import { z } from 'zod'
import { passwordSchema } from '../auth/passwordRules'
import { isValidIndianPhone, normalizePhone } from '../checkout/addressSchema'

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(120, 'Name is too long (120 characters at most)'),
  phone: z.string().trim().refine((v) => v === '' || isValidIndianPhone(v), 'Enter a valid 10-digit Indian mobile number'),
})
export type ProfileValues = z.infer<typeof profileSchema>

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordSchema,
    confirm: z.string().min(1, 'Confirm your new password'),
  })
  .refine((v) => v.confirm === '' || v.newPassword === v.confirm, { path: ['confirm'], message: 'The passwords do not match' })
  .refine((v) => v.newPassword === '' || v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from your current one',
  })
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>

/** What `PUT /me` receives: trimmed name and the bare 10 digits (empty string clears the phone). */
export function toProfileRequest(values: ProfileValues): { name: string; phone: string } {
  const phone = values.phone.trim()
  return { name: values.name.trim(), phone: phone ? normalizePhone(phone) : '' }
}

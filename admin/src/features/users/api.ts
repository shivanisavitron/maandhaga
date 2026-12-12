import { api, cleanParams } from '../../api/client'
import type { PageResponse, Role } from '../../types/api'

export type UserStatus = 'ACTIVE' | 'BLOCKED'

/** docs/api/auth.md, Admin users. `phone` and `lastLoginAt` are omitted when null. */
export interface AdminUser {
  id: number
  name: string
  email: string
  phone?: string
  roles: Role[]
  status: UserStatus
  emailVerified: boolean
  lastLoginAt?: string
  createdAt: string
}

export interface UserListParams {
  q?: string
  role?: Role | ''
  status?: UserStatus | ''
  page?: number
  size?: number
}

export interface CreateAdminInput {
  name: string
  email: string
  phone?: string
  password: string
}

export const usersApi = {
  list: (p: UserListParams, signal?: AbortSignal) =>
    api.get<PageResponse<AdminUser>>('/admin/users', cleanParams({ q: p.q?.trim(), role: p.role, status: p.status, page: p.page, size: p.size }), signal),
  create: (input: CreateAdminInput) => api.post<AdminUser>('/admin/users', input),
  changeRole: (id: number, role: Role) => api.patch<AdminUser>(`/admin/users/${id}/role`, { role }),
  changeStatus: (id: number, status: UserStatus) => api.patch<AdminUser>(`/admin/users/${id}/status`, { status }),
  resetPassword: (id: number, newPassword: string) => api.post<null>(`/admin/users/${id}/reset-password`, { newPassword }),
}

/** At least 8 characters (72 bytes at most), with an upper-case letter, a lower-case letter and a digit. */
export function passwordError(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters'
  if (new TextEncoder().encode(password).length > 72) return 'Use at most 72 characters'
  if (!/\p{Lu}/u.test(password) || !/\p{Ll}/u.test(password) || !/\p{Nd}/u.test(password)) return 'Include an upper-case letter, a lower-case letter and a digit'
  return null
}

const PHONE = /^(?:\+91[\s-]?|91[\s-]?|0)?([6-9]\d{9})$/

/** Optional Indian mobile number; blank is valid. */
export function phoneError(phone: string): string | null {
  const t = phone.trim()
  if (t === '') return null
  return PHONE.test(t) ? null : 'Enter a valid 10-digit Indian mobile number'
}

export function topRole(u: Pick<AdminUser, 'roles'>): Role {
  if (u.roles.includes('SUPER_ADMIN')) return 'SUPER_ADMIN'
  if (u.roles.includes('ADMIN')) return 'ADMIN'
  return 'CUSTOMER'
}

import type { Role, StaffRole, UserDto } from '../types/api'

const RANK: Record<Role, number> = { CUSTOMER: 0, ADMIN: 1, SUPER_ADMIN: 2 }

/** Highest role of the user (hierarchy SUPER_ADMIN > ADMIN > CUSTOMER). */
export function highestRole(user: Pick<UserDto, 'roles'> | null | undefined): Role | null {
  if (!user || !user.roles?.length) return null
  return user.roles.reduce<Role>((best, r) => (RANK[r] > RANK[best] ? r : best), 'CUSTOMER')
}

/** True when the user holds `required` or any higher role. */
export function hasRole(user: Pick<UserDto, 'roles'> | null | undefined, required: Role): boolean {
  const top = highestRole(user)
  return top !== null && RANK[top] >= RANK[required]
}

/** ADMIN or SUPER_ADMIN may use the admin app. */
export function isStaff(user: Pick<UserDto, 'roles'> | null | undefined): boolean {
  return hasRole(user, 'ADMIN')
}

export function roleLabel(role: Role | null): string {
  if (role === 'SUPER_ADMIN') return 'Super admin'
  if (role === 'ADMIN') return 'Admin'
  if (role === 'CUSTOMER') return 'Customer'
  return ''
}

export function maxRole(a: StaffRole | undefined, b: StaffRole | undefined): StaffRole | undefined {
  if (!a) return b
  if (!b) return a
  return RANK[a] >= RANK[b] ? a : b
}

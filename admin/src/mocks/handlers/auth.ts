/** /auth/* and /admin/users/* (docs/api/auth.md). The refresh "cookie" is the stored mock session; tokens are not rotated. */
import type { AuthResponse, Role, UserDto } from '../../types/api'
import { passwordError, phoneError } from '../../features/users/api'
import { readSession, writeSession, type UserRecord } from '../db'
import { badRequest, business, conflict, invalid, notFound } from '../errors'
import { nextId } from '../ids'
import { created, pageOf, route, ApiFail } from '../mockHttp'
import { userView } from '../views'
import { iso } from '../domain'

function userDto(u: UserRecord): UserDto {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, roles: [u.role], emailVerified: u.emailVerified, createdAt: u.createdAt }
}

function authResponse(u: UserRecord): AuthResponse {
  return { accessToken: `mock-access.${u.id}.${Math.random().toString(36).slice(2, 10)}`, tokenType: 'Bearer', expiresIn: 900, user: userDto(u) }
}

export const authHandlers = [
  route('post', '/auth/login', 'public', async (ctx) => {
    const body = await ctx.body<{ email?: string; password?: string }>()
    const email = (body.email ?? '').trim().toLowerCase()
    const errors = []
    if (!email) errors.push({ field: 'email', message: 'must not be blank' })
    if (!body.password) errors.push({ field: 'password', message: 'must not be blank' })
    if (errors.length > 0) throw invalid(...errors)
    const user = ctx.db.users.find((u) => u.email.toLowerCase() === email)
    if (!user || user.password !== body.password) throw new ApiFail(401, 'INVALID_CREDENTIALS', 'Invalid email or password.')
    if (user.status === 'BLOCKED') throw new ApiFail(403, 'ACCOUNT_BLOCKED', 'This account has been blocked. Contact support.')
    user.lastLoginAt = iso()
    writeSession(user.id)
    return authResponse(user)
  }),

  route('post', '/auth/refresh', 'public', (ctx) => {
    const id = readSession()
    const user = id === null ? undefined : ctx.db.users.find((u) => u.id === id)
    if (!user) throw new ApiFail(401, 'INVALID_REFRESH_TOKEN', 'Your session has expired. Please sign in again.')
    if (user.status === 'BLOCKED') {
      writeSession(null)
      throw new ApiFail(403, 'ACCOUNT_BLOCKED', 'This account has been blocked. Contact support.')
    }
    return authResponse(user)
  }),

  route('post', '/auth/logout', 'public', () => {
    writeSession(null)
    return null
  }),

  // ---- staff console (SUPER_ADMIN only) -------------------------------------------------------------------------------

  route('get', '/admin/users', 'super', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const role = ctx.str('role')
    const status = ctx.str('status')
    if (role && !['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'].includes(role)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'role'.`)
    if (status && !['ACTIVE', 'BLOCKED'].includes(status)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'status'.`)
    const { page, size } = ctx.paging()
    const rows = ctx.db.users
      .filter((u) => !q || [u.name, u.email, u.phone ?? ''].some((v) => v.toLowerCase().includes(q)))
      .filter((u) => !role || u.role === role)
      .filter((u) => !status || u.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map(userView)
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/users/:id', 'super', (ctx) => {
    const user = ctx.db.users.find((u) => u.id === ctx.id())
    if (!user) throw notFound('NOT_FOUND', 'User not found.')
    return userView(user)
  }),

  route('post', '/admin/users', 'super', async (ctx) => {
    const b = await ctx.body<{ name?: string; email?: string; phone?: string; password?: string }>()
    const errors = []
    const name = (b.name ?? '').trim()
    const email = (b.email ?? '').trim().toLowerCase()
    if (!name) errors.push({ field: 'name', message: 'must not be blank' })
    else if (name.length > 120) errors.push({ field: 'name', message: 'size must be between 1 and 120' })
    if (!email) errors.push({ field: 'email', message: 'must not be blank' })
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push({ field: 'email', message: 'must be a well-formed email address' })
    const pwd = passwordError(b.password ?? '')
    if (pwd) errors.push({ field: 'password', message: pwd })
    const phone = (b.phone ?? '').trim()
    const phoneMsg = phoneError(phone)
    if (phoneMsg) errors.push({ field: 'phone', message: phoneMsg })
    if (errors.length > 0) throw invalid(...errors)
    if (ctx.db.users.some((u) => u.email.toLowerCase() === email)) throw conflict('EMAIL_ALREADY_REGISTERED', 'An account with this e-mail address already exists.')
    const user: UserRecord = {
      id: nextId(ctx.db, 'user'),
      name,
      email,
      phone: phone ? (/([6-9]\d{9})$/.exec(phone.replace(/[\s-]/g, ''))?.[1] ?? phone) : undefined,
      password: b.password as string,
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerified: false,
      createdAt: iso(),
      addresses: [],
    }
    ctx.db.users.push(user)
    return created(userView(user))
  }),

  route('patch', '/admin/users/:id/role', 'super', async (ctx) => {
    const b = await ctx.body<{ role?: Role }>()
    if (!b.role || !['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'].includes(b.role)) throw invalid({ field: 'role', message: 'must be one of CUSTOMER, ADMIN, SUPER_ADMIN' })
    const user = ctx.db.users.find((u) => u.id === ctx.id())
    if (!user) throw notFound('NOT_FOUND', 'User not found.')
    if (user.id === ctx.user.id) throw business('CANNOT_MODIFY_OWN_ACCOUNT', 'You cannot change your own role or status.')
    if (user.role === 'SUPER_ADMIN' && b.role !== 'SUPER_ADMIN' && ctx.db.users.filter((u) => u.role === 'SUPER_ADMIN' && u.status === 'ACTIVE').length <= 1) {
      throw business('LAST_SUPER_ADMIN', 'The last super admin cannot be demoted.')
    }
    user.role = b.role
    return userView(user)
  }),

  route('patch', '/admin/users/:id/status', 'super', async (ctx) => {
    const b = await ctx.body<{ status?: string }>()
    if (b.status !== 'ACTIVE' && b.status !== 'BLOCKED') throw invalid({ field: 'status', message: 'must be ACTIVE or BLOCKED' })
    const user = ctx.db.users.find((u) => u.id === ctx.id())
    if (!user) throw notFound('NOT_FOUND', 'User not found.')
    if (user.id === ctx.user.id) throw business('CANNOT_MODIFY_OWN_ACCOUNT', 'You cannot change your own role or status.')
    if (b.status === 'BLOCKED' && user.role === 'SUPER_ADMIN' && ctx.db.users.filter((u) => u.role === 'SUPER_ADMIN' && u.status === 'ACTIVE').length <= 1) {
      throw business('LAST_SUPER_ADMIN', 'The last super admin cannot be blocked.')
    }
    user.status = b.status
    return userView(user)
  }),

  route('post', '/admin/users/:id/reset-password', 'super', async (ctx) => {
    const b = await ctx.body<{ newPassword?: string }>()
    const pwd = passwordError(b.newPassword ?? '')
    if (pwd) throw invalid({ field: 'newPassword', message: pwd })
    const user = ctx.db.users.find((u) => u.id === ctx.id())
    if (!user) throw notFound('NOT_FOUND', 'User not found.')
    user.password = b.newPassword as string
    return null
  }),
]

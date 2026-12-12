import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import { passwordError, phoneError, topRole, type AdminUser } from './api'

function u(over: Partial<AdminUser> & Pick<AdminUser, 'id' | 'name' | 'email'>): AdminUser {
  return { roles: ['ADMIN'], status: 'ACTIVE', emailVerified: true, createdAt: '2026-11-01T08:00:00Z', ...over }
}

// The signed-in super admin of `renderApp` has id 1 (see test/utils).
const me = u({ id: 1, name: 'Asha Admin', email: 'asha@maandhaga.in', roles: ['SUPER_ADMIN'] })
const ops = u({ id: 3, name: 'Ops Admin', email: 'ops@maandhaga.in', lastLoginAt: '2026-11-19T09:00:00Z' })
const blocked = u({ id: 4, name: 'Old Staff', email: 'old@maandhaga.in', status: 'BLOCKED' })

describe('user logic', () => {
  it('mirrors the password rules', () => {
    expect(passwordError('Short1')).toBe('Use at least 8 characters')
    expect(passwordError('alllowercase1')).toMatch(/upper-case/)
    expect(passwordError('NOLOWERCASE1')).toMatch(/lower-case/)
    expect(passwordError('NoDigitsHere')).toMatch(/digit/)
    expect(passwordError('Fresh1Passw0rd')).toBeNull()
    expect(passwordError('Aa1'.repeat(30))).toBe('Use at most 72 characters')
  })
  it('mirrors the phone rule and picks the highest role', () => {
    expect(phoneError('')).toBeNull()
    expect(phoneError('+91 9876543210')).toBeNull()
    expect(phoneError('98765 43210')).not.toBeNull()
    expect(phoneError('12345')).not.toBeNull()
    expect(topRole({ roles: ['ADMIN', 'SUPER_ADMIN'] })).toBe('SUPER_ADMIN')
    expect(topRole({ roles: [] })).toBe('CUSTOMER')
  })
})

function useUsers(items: AdminUser[] = [me, ops, blocked]) {
  const seen: URLSearchParams[] = []
  server.use(
    http.get(`${API}/admin/users`, ({ request }) => {
      seen.push(new URL(request.url).searchParams)
      return ok(page(items))
    }),
  )
  return seen
}

describe('Admin users page', () => {
  it('lists users with role and status and has no actions on your own row', async () => {
    useUsers()
    renderApp('/users', 'SUPER_ADMIN')
    expect(await screen.findByText('Ops Admin')).toBeInTheDocument()
    expect(screen.getByText('You')).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Users' })).getByText('Blocked')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change role Asha Admin' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Block Asha Admin' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change role Ops Admin' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unblock Old Staff' })).toBeInTheDocument()
  })

  it('filters by role and status through the query string', async () => {
    const seen = useUsers()
    renderApp('/users', 'SUPER_ADMIN')
    const user = userEvent.setup()
    await screen.findByText('Ops Admin')
    await user.selectOptions(screen.getByLabelText('Role'), 'ADMIN')
    await user.selectOptions(screen.getByLabelText('Status'), 'BLOCKED')
    await waitFor(() => expect(seen.at(-1)?.get('role')).toBe('ADMIN'))
    await waitFor(() => expect(seen.at(-1)?.get('status')).toBe('BLOCKED'))
  })

  it('creates an admin: validates first, maps EMAIL_ALREADY_REGISTERED to the e-mail field, then succeeds', async () => {
    useUsers()
    let attempts = 0
    let body: unknown
    server.use(
      http.post(`${API}/admin/users`, async ({ request }) => {
        attempts++
        body = await request.json()
        return attempts === 1 ? fail(409, 'EMAIL_ALREADY_REGISTERED', 'That e-mail address is already registered') : ok(u({ id: 9, name: 'New Admin', email: 'new@maandhaga.in' }), 201)
      }),
    )
    renderApp('/users', 'SUPER_ADMIN')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Create admin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create admin user' })
    await user.click(within(dialog).getByRole('button', { name: 'Create admin' }))
    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument()
    expect(within(dialog).getByText('E-mail is required')).toBeInTheDocument()
    expect(within(dialog).getByText('Password is required')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/^Name/), 'New Admin')
    await user.type(within(dialog).getByLabelText(/^E-mail/), 'new@maandhaga.in')
    await user.type(within(dialog).getByLabelText(/^Password/), 'weak')
    await user.click(within(dialog).getByRole('button', { name: 'Create admin' }))
    expect(await within(dialog).findByText('Use at least 8 characters')).toBeInTheDocument()
    expect(attempts).toBe(0)
    await user.clear(within(dialog).getByLabelText(/^Password/))
    await user.type(within(dialog).getByLabelText(/^Password/), 'Fresh1Passw0rd')
    await user.click(within(dialog).getByRole('button', { name: 'Create admin' }))
    expect(await within(dialog).findByText('That e-mail address is already registered')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create admin' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(body).toEqual({ name: 'New Admin', email: 'new@maandhaga.in', password: 'Fresh1Passw0rd' })
    expect(await screen.findByText(/can now sign in as an admin/)).toBeInTheDocument()
  })

  it('changes a role and shows LAST_SUPER_ADMIN inline when the server refuses', async () => {
    useUsers()
    let attempts = 0
    let body: unknown
    server.use(
      http.patch(`${API}/admin/users/3/role`, async ({ request }) => {
        attempts++
        body = await request.json()
        return attempts === 1 ? fail(422, 'LAST_SUPER_ADMIN', 'The last super admin cannot be changed') : ok(u({ id: 3, name: 'Ops Admin', email: 'ops@maandhaga.in', roles: ['SUPER_ADMIN'] }))
      }),
    )
    renderApp('/users', 'SUPER_ADMIN')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Change role Ops Admin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change role' })
    expect(within(dialog).getByRole('button', { name: 'Change role' })).toBeDisabled()
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'SUPER_ADMIN')
    expect(within(dialog).getByText(/Super admins can change every setting/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Change role' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The last super admin cannot be changed')
    await user.click(within(dialog).getByRole('button', { name: 'Change role' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(body).toEqual({ role: 'SUPER_ADMIN' })
  })

  it('blocks and unblocks after confirmation', async () => {
    useUsers()
    const calls: unknown[] = []
    server.use(
      http.patch(`${API}/admin/users/:id/status`, async ({ request, params }) => {
        calls.push({ id: params.id, ...((await request.json()) as object) })
        return ok(ops)
      }),
    )
    renderApp('/users', 'SUPER_ADMIN')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Block Ops Admin' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Block this user?' })).getByRole('button', { name: 'Block user' }))
    await waitFor(() => expect(calls).toEqual([{ id: '3', status: 'BLOCKED' }]))
    await user.click(await screen.findByRole('button', { name: 'Unblock Old Staff' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Unblock this user?' })).getByRole('button', { name: 'Unblock user' }))
    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls[1]).toEqual({ id: '4', status: 'ACTIVE' })
  })

  it('resets a password with the rule check', async () => {
    useUsers()
    let body: unknown
    server.use(
      http.post(`${API}/admin/users/3/reset-password`, async ({ request }) => {
        body = await request.json()
        return ok(null)
      }),
    )
    renderApp('/users', 'SUPER_ADMIN')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Reset password Ops Admin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reset password' })
    await user.type(within(dialog).getByLabelText(/^New password/), 'short')
    await user.click(within(dialog).getByRole('button', { name: 'Reset password' }))
    expect(await within(dialog).findByText('Use at least 8 characters')).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText(/^New password/))
    await user.type(within(dialog).getByLabelText(/^New password/), 'Fresh1Passw0rd')
    await user.click(within(dialog).getByRole('button', { name: 'Reset password' }))
    await waitFor(() => expect(body).toEqual({ newPassword: 'Fresh1Passw0rd' }))
    expect(await screen.findByText(/Password reset for Ops Admin/)).toBeInTheDocument()
  })

  it('shows the empty state and a graceful 403', async () => {
    useUsers([])
    const { unmount } = renderApp('/users', 'SUPER_ADMIN')
    expect(await screen.findByText('No users found')).toBeInTheDocument()
    unmount()
    server.use(http.get(`${API}/admin/users`, () => fail(403, 'FORBIDDEN', 'Access denied')))
    renderApp('/users', 'SUPER_ADMIN')
    expect(await screen.findByText(/Only a super admin can change this/)).toBeInTheDocument()
  })
})

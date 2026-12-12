import { useState } from 'react'
import { useAppSelector, useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import type { Role } from '../../../types/api'
import { formatDateTime } from '../../../utils/format'
import { roleLabel } from '../../../utils/roles'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { topRole, usersApi, type AdminUser, type UserStatus } from '../api'
import { ChangeRoleDialog, CreateAdminDialog, ResetPasswordDialog } from '../components/UserDialogs'

export default function UsersPage() {
  useDocumentTitle('Admin users')
  const toast = useToast()
  const me = useAppSelector((s) => s.auth.user)
  const [q, setQ] = useState('')
  const [role, setRole] = useState<Role | ''>('')
  const [status, setStatus] = useState<UserStatus | ''>('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const query = useApiQuery((signal) => usersApi.list({ q, role, status, page, size }, signal), JSON.stringify({ q, role, status, page, size }))
  const [creating, setCreating] = useState(false)
  const [roleFor, setRoleFor] = useState<AdminUser | null>(null)
  const [resetFor, setResetFor] = useState<AdminUser | null>(null)
  const [statusFor, setStatusFor] = useState<AdminUser | null>(null)

  const isMe = (u: AdminUser) => me?.id === u.id

  const columns: Column<AdminUser>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (u) => (
        <div>
          <p className="font-medium text-charcoal">
            {u.name}
            {isMe(u) ? <span className="ml-2 rounded-full bg-beige px-2 py-0.5 text-xs font-normal text-muted">You</span> : null}
          </p>
          <p className="text-xs text-muted">{u.email}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', cell: (u) => <StatusBadge status={topRole(u)} label={roleLabel(topRole(u))} tone={topRole(u) === 'CUSTOMER' ? 'neutral' : 'info'} /> },
    { key: 'status', header: 'Status', cell: (u) => <StatusBadge status={u.status} /> },
    { key: 'last', header: 'Last sign-in', hideOnMobile: true, cell: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never') },
    { key: 'created', header: 'Created', hideOnMobile: true, cell: (u) => formatDateTime(u.createdAt) },
  ]

  async function confirmStatus() {
    if (!statusFor) return
    const next: UserStatus = statusFor.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE'
    await usersApi.changeStatus(statusFor.id, next)
    toast.success(next === 'BLOCKED' ? `${statusFor.name} is blocked and signed out.` : `${statusFor.name} can sign in again.`)
    setStatusFor(null)
    query.reload()
  }

  const filtersActive = Boolean(q || role || status)

  return (
    <>
      <PageHeader
        title="Admin users"
        description="Staff accounts. Create admins, change roles, block access or reset a password."
        actions={
          <Button icon="plus" onClick={() => setCreating(true)}>
            Create admin
          </Button>
        }
      />
      <AdminDataTable<AdminUser>
        caption="Users"
        columns={columns}
        rows={query.data?.items}
        getRowId={(u) => u.id}
        loading={query.loading}
        error={query.error ? cmsErrorMessage(query.error) : null}
        onRetry={query.reload}
        search={{
          value: q,
          onChange: (v) => {
            setQ(v)
            setPage(0)
          },
          placeholder: 'Search name, e-mail or phone',
          label: 'Search users',
        }}
        filters={
          <>
            <SelectField
              label="Role"
              hideLabel
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role | '')
                setPage(0)
              }}
              className="w-40"
            >
              <option value="">All roles</option>
              <option value="SUPER_ADMIN">Super admins</option>
              <option value="ADMIN">Admins</option>
              <option value="CUSTOMER">Customers</option>
            </SelectField>
            <SelectField
              label="Status"
              hideLabel
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as UserStatus | '')
                setPage(0)
              }}
              className="w-40"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="BLOCKED">Blocked</option>
            </SelectField>
          </>
        }
        filtersActive={filtersActive}
        pagination={
          query.data
            ? { page: query.data.page, size: query.data.size, totalItems: query.data.totalItems, totalPages: query.data.totalPages, onPageChange: setPage, onSizeChange: (s) => { setSize(s); setPage(0) } }
            : undefined
        }
        rowLabel={(u) => u.name}
        rowActions={(u) => [
          { label: 'Change role', hidden: isMe, onClick: () => setRoleFor(u) },
          { label: u.status === 'ACTIVE' ? 'Block' : 'Unblock', danger: u.status === 'ACTIVE', hidden: isMe, onClick: () => setStatusFor(u) },
          { label: 'Reset password', hidden: isMe, onClick: () => setResetFor(u) },
        ]}
        empty={{ title: 'No users found' }}
      />
      <CreateAdminDialog open={creating} onClose={() => setCreating(false)} onSaved={query.reload} />
      <ChangeRoleDialog user={roleFor} onClose={() => setRoleFor(null)} onSaved={() => query.reload()} />
      <ResetPasswordDialog user={resetFor} onClose={() => setResetFor(null)} />
      <ConfirmDialog
        open={statusFor !== null}
        title={statusFor?.status === 'ACTIVE' ? 'Block this user?' : 'Unblock this user?'}
        confirmLabel={statusFor?.status === 'ACTIVE' ? 'Block user' : 'Unblock user'}
        danger={statusFor?.status === 'ACTIVE'}
        onConfirm={confirmStatus}
        onClose={() => setStatusFor(null)}
      >
        <p>
          <strong>{statusFor?.name}</strong> ({statusFor?.email})
        </p>
        <p className="text-muted">{statusFor?.status === 'ACTIVE' ? 'They are signed out everywhere and cannot sign in until you unblock them.' : 'They will be able to sign in again.'}</p>
      </ConfirmDialog>
    </>
  )
}

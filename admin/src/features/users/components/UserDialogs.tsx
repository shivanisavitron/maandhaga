import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { SelectField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner, Notice } from '../../../components/common/ui'
import type { Role } from '../../../types/api'
import { EMAIL_PATTERN } from '../../settings/shared/validators'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { passwordError, phoneError, topRole, usersApi, type AdminUser } from '../api'

type CreateField = 'name' | 'email' | 'phone' | 'password'

function CreateForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' })
  const [errors, setErrors] = useState<Partial<Record<CreateField, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function set(key: CreateField, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const found: Partial<Record<CreateField, string>> = {}
    if (!form.name.trim()) found.name = 'Name is required'
    else if (form.name.trim().length > 120) found.name = 'At most 120 characters'
    if (!form.email.trim()) found.email = 'E-mail is required'
    else if (!EMAIL_PATTERN.test(form.email.trim())) found.email = 'Enter a valid e-mail address'
    const phone = phoneError(form.phone)
    if (phone) found.phone = phone
    if (!form.password) found.password = 'Password is required'
    else {
      const p = passwordError(form.password)
      if (p) found.password = p
    }
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await usersApi.create({ name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined, password: form.password })
      toast.success(`${form.name.trim()} can now sign in as an admin.`)
      onSaved()
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, ['name', 'email', 'phone', 'password'] as const, { EMAIL_ALREADY_REGISTERED: 'email' })
      setErrors(split.fields)
      setFormError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {formError ? <ErrorBanner message={formError} /> : null}
      <Notice>The new account gets the Admin role: products, orders and customers, but not the site editor.</Notice>
      <TextField label="Name" required value={form.name} maxLength={120} onChange={(e) => set('name', e.target.value)} error={errors.name} />
      <TextField label="E-mail" required type="email" autoComplete="off" value={form.email} maxLength={190} onChange={(e) => set('email', e.target.value)} error={errors.email} />
      <TextField label="Phone" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} hint="Optional. A 10-digit mobile number." />
      <TextField
        label="Password"
        required
        type="password"
        autoComplete="new-password"
        value={form.password}
        onChange={(e) => set('password', e.target.value)}
        error={errors.password}
        hint="At least 8 characters with upper-case, lower-case and a digit. Share it securely."
      />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Create admin
        </Button>
      </div>
    </form>
  )
}

export function CreateAdminDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  return (
    <Overlay open={open} onClose={onClose} title="Create admin user" size="md">
      <CreateForm onClose={onClose} onSaved={onSaved} />
    </Overlay>
  )
}

function RoleForm({ user, onClose, onSaved }: { user: AdminUser; onClose: () => void; onSaved: (u: AdminUser) => void }) {
  const toast = useToast()
  const [role, setRole] = useState<Role>(topRole(user))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const saved = await usersApi.changeRole(user.id, role)
      toast.success(`${user.name} is now ${role === 'SUPER_ADMIN' ? 'a super admin' : role === 'ADMIN' ? 'an admin' : 'a customer'}.`)
      onSaved(saved)
      onClose()
    } catch (e) {
      setError(splitServerErrors(e, [] as const).banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      {error ? <ErrorBanner message={error} /> : null}
      <SelectField label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
        <option value="CUSTOMER">Customer (no access to this console)</option>
        <option value="ADMIN">Admin</option>
        <option value="SUPER_ADMIN">Super admin</option>
      </SelectField>
      {role === 'SUPER_ADMIN' ? <Notice tone="warning">Super admins can change every setting, the theme and all admin accounts.</Notice> : null}
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={role === topRole(user)}>
          Change role
        </Button>
      </div>
    </form>
  )
}

export function ChangeRoleDialog({ user, onClose, onSaved }: { user: AdminUser | null; onClose: () => void; onSaved: (u: AdminUser) => void }) {
  return (
    <Overlay open={user !== null} onClose={onClose} title="Change role" description={user ? `${user.name} (${user.email})` : undefined} size="sm">
      {user ? <RoleForm key={user.id} user={user} onClose={onClose} onSaved={onSaved} /> : null}
    </Overlay>
  )
}

function ResetForm({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const problem = password ? passwordError(password) : 'Enter a new password'
    if (problem) {
      setFieldError(problem)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await usersApi.resetPassword(user.id, password)
      toast.success(`Password reset for ${user.name}. Their sessions were signed out.`)
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, ['newPassword'] as const)
      setFieldError(split.fields.newPassword)
      setError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {error ? <ErrorBanner message={error} /> : null}
      <TextField
        label="New password"
        required
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value)
          setFieldError(undefined)
        }}
        error={fieldError}
        hint="At least 8 characters with upper-case, lower-case and a digit. All their sessions are signed out."
      />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Reset password
        </Button>
      </div>
    </form>
  )
}

export function ResetPasswordDialog({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  return (
    <Overlay open={user !== null} onClose={onClose} title="Reset password" description={user ? `${user.name} (${user.email})` : undefined} size="sm">
      {user ? <ResetForm key={user.id} user={user} onClose={onClose} /> : null}
    </Overlay>
  )
}

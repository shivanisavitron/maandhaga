import { Navigate, Outlet, useLocation, useMatches } from 'react-router-dom'
import { ButtonLink, Spinner } from '../components/common/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { hasRole, maxRole } from '../utils/roles'
import { useAppSelector } from './hooks'
import type { RouteHandle } from './navTypes'

/** Everything inside needs a signed-in ADMIN/SUPER_ADMIN. Waits for the silent session restore first. */
export function RequireStaff() {
  const status = useAppSelector((s) => s.auth.status)
  const location = useLocation()
  if (status === 'unknown') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-beige/30">
        <Spinner label="Restoring your session" />
      </div>
    )
  }
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return <Outlet />
}

function Forbidden() {
  useDocumentTitle('Not allowed')
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <div className="mb-4 h-px w-12 bg-nude" aria-hidden="true" />
      <h1 className="font-serif text-3xl text-charcoal">You do not have access to this page</h1>
      <p className="mt-2 text-sm text-muted">This area is limited to super admins. Ask a super admin if you need it.</p>
      <ButtonLink to="/dashboard" variant="secondary" className="mt-6">
        Back to the dashboard
      </ButtonLink>
    </div>
  )
}

/** Enforces `handle.minRole` of the matched routes (the highest one wins) and shows a 403 page otherwise. */
export function RequireRole() {
  const user = useAppSelector((s) => s.auth.user)
  const matches = useMatches()
  const required = matches.reduce<RouteHandle['minRole']>((acc, m) => maxRole(acc, (m.handle as RouteHandle | undefined)?.minRole), undefined)
  if (required && !hasRole(user, required)) return <Forbidden />
  return <Outlet />
}

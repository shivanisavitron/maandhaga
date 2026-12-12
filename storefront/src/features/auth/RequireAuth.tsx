import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAppSelector } from '../../app/hooks'

/**
 * Route guard for signed-in pages (account, checkout...). Use as a layout route:
 *   { element: <RequireAuth />, children: [ { path: '/account', ... } ] }
 * While the session is being restored (page load) nothing is rendered, so a refresh on /account does not flash the
 * login page. Guests are sent to `/login?next=<current url>` and come back after signing in.
 */
export function RequireAuth() {
  const status = useAppSelector((s) => s.auth.status)
  const location = useLocation()
  if (status === 'unknown') {
    return (
      <div role="status" aria-label="Loading" className="container-page py-24 text-center text-sm text-muted">
        Loading...
      </div>
    )
  }
  if (status !== 'authenticated') {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  }
  return <Outlet />
}

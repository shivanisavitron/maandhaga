import { Link, useMatches } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

/** Breadcrumb trail from the `handle.crumb` of the matched routes (always starts with the dashboard). */
export function Breadcrumbs() {
  const matches = useMatches()
  const crumbs = matches
    .map((m) => ({ crumb: (m.handle as RouteHandle | undefined)?.crumb, pathname: m.pathname }))
    .filter((c): c is { crumb: string; pathname: string } => Boolean(c.crumb))
  if (crumbs.length === 0 || (crumbs.length === 1 && crumbs[0].crumb === 'Dashboard')) return null
  const trail = crumbs[0].crumb === 'Dashboard' ? crumbs : [{ crumb: 'Dashboard', pathname: '/dashboard' }, ...crumbs]
  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        {trail.map((c, i) => {
          const last = i === trail.length - 1
          return (
            <li key={`${c.pathname}-${i}`} className="flex items-center gap-1.5">
              {last ? (
                <span aria-current="page" className="text-charcoal">
                  {c.crumb}
                </span>
              ) : (
                <Link to={c.pathname} className="transition-colors hover:text-charcoal">
                  {c.crumb}
                </Link>
              )}
              {last ? null : <span aria-hidden="true">/</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

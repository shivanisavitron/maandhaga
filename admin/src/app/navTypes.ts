import type { StaffRole, UserDto } from '../types/api'
import { hasRole } from '../utils/roles'
import type { IconName } from '../components/common/Icon'

export type NavGroupId = 'overview' | 'catalog' | 'sales' | 'storefront' | 'admin'

export interface NavItem {
  id: string
  label: string
  /** Absolute path, e.g. `/products`. */
  to: string
  icon: IconName
  group: NavGroupId
  /** Position inside the group (ascending). */
  order: number
  /** Minimum role. Defaults to ADMIN. SUPER_ADMIN items are hidden from ADMIN and also guarded on the route. */
  minRole?: StaffRole
}

export const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'catalog', label: 'Catalogue' },
  { id: 'sales', label: 'Sales & customers' },
  { id: 'storefront', label: 'Storefront content' },
  { id: 'admin', label: 'Administration' },
]

/** Route `handle` used by the layout: breadcrumb text and the role needed to open the route. */
export interface RouteHandle {
  crumb?: string
  minRole?: StaffRole
}

/** Items the user may see, grouped in display order. Empty groups are dropped. */
export function visibleNav(items: NavItem[], user: Pick<UserDto, 'roles'> | null) {
  const allowed = items.filter((i) => hasRole(user, i.minRole ?? 'ADMIN'))
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: allowed.filter((i) => i.group === g.id).sort((a, b) => a.order - b.order || a.label.localeCompare(b.label)),
  })).filter((g) => g.items.length > 0)
}

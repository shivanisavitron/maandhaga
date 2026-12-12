import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'collections', label: 'Collections', to: '/collections', icon: 'layers', group: 'storefront', order: 40, minRole: 'SUPER_ADMIN' },
]

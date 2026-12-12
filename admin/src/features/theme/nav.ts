import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'theme', label: 'Theme', to: '/theme', icon: 'palette', group: 'storefront', order: 10, minRole: 'SUPER_ADMIN' },
]

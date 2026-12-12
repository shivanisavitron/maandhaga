import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'pages', label: 'Pages', to: '/pages', icon: 'file', group: 'storefront', order: 60, minRole: 'SUPER_ADMIN' },
]

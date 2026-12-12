import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings', group: 'admin', order: 20, minRole: 'SUPER_ADMIN' },
]

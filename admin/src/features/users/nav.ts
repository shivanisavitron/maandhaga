import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'users', label: 'Admin users', to: '/users', icon: 'user', group: 'admin', order: 10, minRole: 'SUPER_ADMIN' },
]

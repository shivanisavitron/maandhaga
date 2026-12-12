import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'menus', label: 'Menus', to: '/menus', icon: 'menu', group: 'storefront', order: 70, minRole: 'SUPER_ADMIN' },
]

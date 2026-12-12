import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'sections', label: 'Homepage sections', to: '/sections', icon: 'layout', group: 'storefront', order: 30, minRole: 'SUPER_ADMIN' },
]

import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'banners', label: 'Banners', to: '/banners', icon: 'image', group: 'storefront', order: 20, minRole: 'SUPER_ADMIN' },
]

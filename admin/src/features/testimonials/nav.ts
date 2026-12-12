import type { NavItem } from '../../app/navTypes'

export const navItems: NavItem[] = [
  { id: 'testimonials', label: 'Testimonials', to: '/testimonials', icon: 'quote', group: 'storefront', order: 50, minRole: 'SUPER_ADMIN' },
]

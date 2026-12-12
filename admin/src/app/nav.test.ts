import { featureRoutes } from './featureRoutes'
import { allNavItems } from './nav'
import { visibleNav } from './navTypes'
import { hasRole } from '../utils/roles'
import type { UserDto } from '../types/api'

const u = (role: 'ADMIN' | 'SUPER_ADMIN' | 'CUSTOMER') => ({ roles: [role] }) as Pick<UserDto, 'roles'>

const PLANNED = [
  'dashboard', 'products', 'categories', 'sizes-colors', 'inventory', 'media', 'orders', 'returns', 'refunds', 'customers', 'coupons',
  'reviews', 'newsletter', 'settings', 'theme', 'banners', 'sections', 'collections', 'testimonials', 'pages', 'menus', 'users',
]

const SUPER_ONLY = ['settings', 'theme', 'banners', 'sections', 'collections', 'testimonials', 'pages', 'menus', 'users']

describe('navigation composed from features/*/nav.ts', () => {
  it('has an item for every planned feature', () => {
    const ids = allNavItems.map((i) => i.id)
    for (const id of PLANNED) expect(ids, id).toContain(id)
  })

  it('hides SUPER_ADMIN-only items from ADMIN and shows them to SUPER_ADMIN', () => {
    const adminIds = visibleNav(allNavItems, u('ADMIN')).flatMap((g) => g.items.map((i) => i.id))
    const superIds = visibleNav(allNavItems, u('SUPER_ADMIN')).flatMap((g) => g.items.map((i) => i.id))
    for (const id of SUPER_ONLY) {
      expect(adminIds, id).not.toContain(id)
      expect(superIds, id).toContain(id)
    }
    for (const id of ['dashboard', 'products', 'orders', 'newsletter', 'inventory', 'media']) expect(adminIds, id).toContain(id)
  })

  it('shows nothing to a customer', () => {
    expect(visibleNav(allNavItems, u('CUSTOMER'))).toEqual([])
  })

  it('every nav item points at a registered route with the same minimum role', () => {
    const byPath = new Map(featureRoutes.map((r) => [r.path, r.handle as { minRole?: string } | undefined]))
    for (const item of allNavItems) {
      const key = item.to.replace(/^\//, '')
      expect(byPath.has(key), `route for ${item.to}`).toBe(true)
      expect(byPath.get(key)?.minRole ?? 'ADMIN').toBe(item.minRole ?? 'ADMIN')
    }
  })

  it('role hierarchy lets SUPER_ADMIN do everything ADMIN can', () => {
    expect(hasRole(u('SUPER_ADMIN'), 'ADMIN')).toBe(true)
    expect(hasRole(u('ADMIN'), 'SUPER_ADMIN')).toBe(false)
  })
})

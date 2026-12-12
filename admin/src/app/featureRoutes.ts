import type { RouteObject } from 'react-router-dom'

/**
 * Every `features/<name>/routes.tsx` exports `routes: RouteObject[]` (paths relative to the admin layout, no
 * leading slash; lazy-load page components; set `handle: { crumb, minRole }` — see RouteHandle).
 */
const modules = import.meta.glob<{ routes?: RouteObject[] }>('../features/*/routes.tsx', { eager: true })

export const featureRoutes: RouteObject[] = Object.values(modules).flatMap((m) => m.routes ?? [])

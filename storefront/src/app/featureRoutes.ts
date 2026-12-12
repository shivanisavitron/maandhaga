import type { RouteObject } from 'react-router-dom'

/**
 * Every `features/<name>/routes.tsx` exports `routes: RouteObject[]` (absolute paths, lazy-loaded pages). They are
 * all composed here, so a task that owns a feature only edits files inside its own feature folder.
 */
const modules = import.meta.glob<{ routes?: RouteObject[] }>('../features/*/routes.tsx', { eager: true })

export const featureRoutes: RouteObject[] = Object.values(modules).flatMap((m) => m.routes ?? [])

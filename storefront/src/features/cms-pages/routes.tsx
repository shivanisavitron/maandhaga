import type { RouteObject } from 'react-router-dom'

export const routes: RouteObject[] = [
  { path: '/pages/:slug', lazy: async () => ({ Component: (await import('./pages/CmsPage')).default }) },
]

import type { RouteObject } from 'react-router-dom'

export const routes: RouteObject[] = [
  { path: '/product/:slug', lazy: async () => ({ Component: (await import('./pages/ProductPage')).default }) },
]

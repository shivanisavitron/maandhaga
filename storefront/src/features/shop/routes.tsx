import type { RouteObject } from 'react-router-dom'

export const routes: RouteObject[] = [{ path: '/shop', lazy: async () => ({ Component: (await import('./pages/ShopPage')).default }) }]

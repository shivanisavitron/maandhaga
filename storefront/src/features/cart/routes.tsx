import type { RouteObject } from 'react-router-dom'

/** `/cart` is public: guests see their stored bag, signed-in users the server cart. */
export const routes: RouteObject[] = [
  { path: '/cart', lazy: async () => ({ Component: (await import('./pages/CartPage')).default }) },
]

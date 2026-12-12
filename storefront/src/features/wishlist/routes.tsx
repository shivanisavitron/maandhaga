import type { RouteObject } from 'react-router-dom'

/** `/wishlist` is public so a guest sees a sign-in prompt instead of a silent redirect. */
export const routes: RouteObject[] = [
  { path: '/wishlist', lazy: async () => ({ Component: (await import('./pages/WishlistPage')).default }) },
]

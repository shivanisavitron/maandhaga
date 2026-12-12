import type { RouteObject } from 'react-router-dom'
import { RequireAuth } from '../auth/RequireAuth'

/**
 * The whole signed-in account area lives in ONE route tree (guard + side navigation rendered once), so moving between
 * profile, addresses, orders and returns never remounts the shell. The orders, returns and reviews features own the
 * pages under `features/<name>/pages`; they are mounted here. Guests are sent to `/login?next=<url>`.
 */
export const routes: RouteObject[] = [
  {
    element: <RequireAuth />,
    children: [
      {
        lazy: async () => ({ Component: (await import('./AccountLayout')).default }),
        children: [
          { path: '/account', lazy: async () => ({ Component: (await import('./pages/ProfilePage')).default }) },
          { path: '/account/addresses', lazy: async () => ({ Component: (await import('./pages/AddressesPage')).default }) },
          { path: '/account/orders', lazy: async () => ({ Component: (await import('../orders/pages/OrdersPage')).default }) },
          { path: '/account/orders/:orderNumber', lazy: async () => ({ Component: (await import('../orders/pages/OrderDetailPage')).default }) },
          { path: '/account/orders/:orderNumber/return', lazy: async () => ({ Component: (await import('../returns/pages/ReturnRequestPage')).default }) },
          { path: '/account/orders/:orderNumber/review/:orderItemId', lazy: async () => ({ Component: (await import('../reviews/pages/WriteReviewPage')).default }) },
          { path: '/account/returns', lazy: async () => ({ Component: (await import('../returns/pages/ReturnsPage')).default }) },
          { path: '/account/returns/:id', lazy: async () => ({ Component: (await import('../returns/pages/ReturnDetailPage')).default }) },
        ],
      },
    ],
  },
]

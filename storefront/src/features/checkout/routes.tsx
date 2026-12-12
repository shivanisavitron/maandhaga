import type { RouteObject } from 'react-router-dom'
import { RequireAuth } from '../auth/RequireAuth'

/**
 * Checkout (signed-in customers only; guests are sent to `/login?next=/checkout`) and the order confirmation. The
 * confirmation lives under `/checkout/confirmation/:orderNumber` so the orders feature keeps `/account/orders/*` to itself.
 */
export const routes: RouteObject[] = [
  {
    element: <RequireAuth />,
    children: [
      { path: '/checkout', lazy: async () => ({ Component: (await import('./pages/CheckoutPage')).default }) },
      { path: '/checkout/confirmation/:orderNumber', lazy: async () => ({ Component: (await import('./pages/OrderConfirmationPage')).default }) },
    ],
  },
]

import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const OrdersPage = lazy(() => import('./pages/OrdersPage'))
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'))

const handle: RouteHandle = { crumb: 'Orders' }

export const routes: RouteObject[] = [
  {
    path: 'orders',
    handle,
    children: [
      { index: true, element: <OrdersPage /> },
      { path: ':id', element: <OrderDetailPage />, handle: { crumb: 'Order' } },
    ],
  },
]

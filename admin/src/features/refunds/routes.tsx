import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const RefundsPage = lazy(() => import('./pages/RefundsPage'))
const RefundDetailPage = lazy(() => import('./pages/RefundDetailPage'))

const handle: RouteHandle = { crumb: 'Refunds' }

export const routes: RouteObject[] = [
  {
    path: 'refunds',
    handle,
    children: [
      { index: true, element: <RefundsPage /> },
      { path: ':id', element: <RefundDetailPage />, handle: { crumb: 'Refund' } },
    ],
  },
]

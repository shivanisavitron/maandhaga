import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const ReturnsPage = lazy(() => import('./pages/ReturnsPage'))
const ReturnDetailPage = lazy(() => import('./pages/ReturnDetailPage'))

const handle: RouteHandle = { crumb: 'Returns' }

export const routes: RouteObject[] = [
  {
    path: 'returns',
    handle,
    children: [
      { index: true, element: <ReturnsPage /> },
      { path: ':id', element: <ReturnDetailPage />, handle: { crumb: 'Request' } },
    ],
  },
]

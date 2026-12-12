import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const CustomersPage = lazy(() => import('./pages/CustomersPage'))
const CustomerDetailPage = lazy(() => import('./pages/CustomerDetailPage'))

const handle: RouteHandle = { crumb: 'Customers' }

export const routes: RouteObject[] = [
  {
    path: 'customers',
    handle,
    children: [
      { index: true, element: <CustomersPage /> },
      { path: ':id', element: <CustomerDetailPage />, handle: { crumb: 'Customer' } },
    ],
  },
]

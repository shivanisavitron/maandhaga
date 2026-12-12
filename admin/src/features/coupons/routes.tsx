import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const CouponsPage = lazy(() => import('./pages/CouponsPage'))
const CouponFormPage = lazy(() => import('./pages/CouponFormPage'))

const handle: RouteHandle = { crumb: 'Coupons' }

export const routes: RouteObject[] = [
  {
    path: 'coupons',
    handle,
    children: [
      { index: true, element: <CouponsPage /> },
      { path: 'new', element: <CouponFormPage />, handle: { crumb: 'New coupon' } },
      { path: ':id/edit', element: <CouponFormPage />, handle: { crumb: 'Edit coupon' } },
    ],
  },
]

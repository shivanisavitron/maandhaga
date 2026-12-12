import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const BannersPage = lazy(() => import('./pages/BannersPage'))

const handle: RouteHandle = { crumb: 'Banners', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'banners', element: <BannersPage />, handle }]

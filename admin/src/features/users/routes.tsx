import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const UsersPage = lazy(() => import('./pages/UsersPage'))

const handle: RouteHandle = { crumb: 'Admin users', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'users', element: <UsersPage />, handle }]

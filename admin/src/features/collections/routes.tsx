import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const CollectionsPage = lazy(() => import('./pages/CollectionsPage'))

const handle: RouteHandle = { crumb: 'Collections', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'collections', element: <CollectionsPage />, handle }]

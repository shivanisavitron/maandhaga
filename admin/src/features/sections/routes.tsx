import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const SectionsPage = lazy(() => import('./pages/SectionsPage'))

const handle: RouteHandle = { crumb: 'Homepage sections', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'sections', element: <SectionsPage />, handle }]

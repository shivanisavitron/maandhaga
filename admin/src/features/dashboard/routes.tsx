import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))

const handle: RouteHandle = { crumb: 'Dashboard' }

export const routes: RouteObject[] = [{ path: 'dashboard', element: <DashboardPage />, handle }]

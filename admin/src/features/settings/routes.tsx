import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const SettingsPage = lazy(() => import('./pages/SettingsPage'))

const handle: RouteHandle = { crumb: 'Settings', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'settings', element: <SettingsPage />, handle }]

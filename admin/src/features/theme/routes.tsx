import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const ThemePage = lazy(() => import('./pages/ThemePage'))

const handle: RouteHandle = { crumb: 'Theme', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'theme', element: <ThemePage />, handle }]

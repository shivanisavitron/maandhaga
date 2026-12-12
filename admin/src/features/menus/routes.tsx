import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const MenusPage = lazy(() => import('./pages/MenusPage'))

const handle: RouteHandle = { crumb: 'Menus', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'menus', element: <MenusPage />, handle }]

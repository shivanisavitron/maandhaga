import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'

const InventoryPage = lazy(() => import('./pages/InventoryPage'))

export const routes: RouteObject[] = [{ path: 'inventory', element: <InventoryPage />, handle: { crumb: 'Inventory' } }]

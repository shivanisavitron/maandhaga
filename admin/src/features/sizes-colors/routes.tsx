import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'

const SizesColorsPage = lazy(() => import('./pages/SizesColorsPage'))

export const routes: RouteObject[] = [{ path: 'sizes-colors', element: <SizesColorsPage />, handle: { crumb: 'Sizes & colours' } }]

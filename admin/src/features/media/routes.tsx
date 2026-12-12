import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'

const MediaPage = lazy(() => import('./pages/MediaPage'))

export const routes: RouteObject[] = [{ path: 'media', element: <MediaPage />, handle: { crumb: 'Media library' } }]

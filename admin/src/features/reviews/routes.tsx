import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const ReviewsPage = lazy(() => import('./pages/ReviewsPage'))

const handle: RouteHandle = { crumb: 'Reviews' }

export const routes: RouteObject[] = [{ path: 'reviews', element: <ReviewsPage />, handle }]

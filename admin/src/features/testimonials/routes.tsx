import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const TestimonialsPage = lazy(() => import('./pages/TestimonialsPage'))

const handle: RouteHandle = { crumb: 'Testimonials', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [{ path: 'testimonials', element: <TestimonialsPage />, handle }]

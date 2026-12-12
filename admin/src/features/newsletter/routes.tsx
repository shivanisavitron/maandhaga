import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const NewsletterPage = lazy(() => import('./pages/NewsletterPage'))

const handle: RouteHandle = { crumb: 'Newsletter' }

export const routes: RouteObject[] = [{ path: 'newsletter', element: <NewsletterPage />, handle }]

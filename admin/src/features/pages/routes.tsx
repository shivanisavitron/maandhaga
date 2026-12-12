import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'
import type { RouteHandle } from '../../app/navTypes'

const PagesPage = lazy(() => import('./pages/PagesPage'))
const PageEditPage = lazy(() => import('./pages/PageEditPage'))

const handle: RouteHandle = { crumb: 'Pages', minRole: 'SUPER_ADMIN' }
const editHandle: RouteHandle = { crumb: 'Edit page', minRole: 'SUPER_ADMIN' }

export const routes: RouteObject[] = [
  { path: 'pages', element: <PagesPage />, handle },
  { path: 'pages/new', element: <PageEditPage />, handle: { crumb: 'New page', minRole: 'SUPER_ADMIN' } satisfies RouteHandle },
  { path: 'pages/:id', element: <PageEditPage />, handle: editHandle },
]

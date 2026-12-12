import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import { Spinner } from '../components/common/ui'
import { AdminLayout } from '../components/layout/AdminLayout'
import { RouteError } from '../components/layout/RouteError'
import { featureRoutes } from './featureRoutes'
import { RequireRole, RequireStaff } from './guards'

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'))
const NotFoundPage = lazy(() => import('../components/layout/NotFoundPage'))

/**
 * Route tree. `/login` is public; everything else needs a signed-in ADMIN/SUPER_ADMIN (RequireStaff) and the
 * `minRole` declared in the feature route handles (RequireRole). Exported as a function so tests can mount it
 * in a memory router, optionally with their own feature routes.
 */
export function createRoutes(features: RouteObject[] = featureRoutes): RouteObject[] {
  return [
    {
      path: '/login',
      element: (
        <Suspense fallback={<Spinner />}>
          <LoginPage />
        </Suspense>
      ),
    },
    {
      element: <RequireStaff />,
      children: [
        {
          element: <AdminLayout />,
          errorElement: <RouteError />,
          children: [
            {
              element: <RequireRole />,
              children: [
                { index: true, element: <Navigate to="/dashboard" replace /> },
                ...features,
                { path: '*', element: <NotFoundPage />, handle: { crumb: 'Not found' } },
              ],
            },
          ],
        },
      ],
    },
  ]
}

export function createAppRouter() {
  return createBrowserRouter(createRoutes())
}

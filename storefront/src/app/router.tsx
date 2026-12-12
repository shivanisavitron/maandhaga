import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router-dom'
import NotFoundPage from '../components/layout/NotFoundPage'
import { InitialFallback, RootLayout } from '../components/layout/RootLayout'
import { RouteError } from '../components/layout/RouteError'
import { featureRoutes } from './featureRoutes'

/**
 * Route tree: one layout (announcement bar, header, footer, cart drawer) around every feature's routes plus the 404.
 * Exported as a function so tests can mount it in a memory router, optionally with their own feature routes.
 */
export function createRoutes(features: RouteObject[] = featureRoutes): RouteObject[] {
  return [
    {
      element: <RootLayout />,
      errorElement: <RouteError />,
      hydrateFallbackElement: <InitialFallback />,
      children: [
        ...features,
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ]
}

export function createAppRouter() {
  return createBrowserRouter(createRoutes())
}

export function createTestRouter(path: string, features?: RouteObject[]) {
  return createMemoryRouter(createRoutes(features), { initialEntries: [path] })
}

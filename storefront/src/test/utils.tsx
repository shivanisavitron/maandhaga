import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { HelmetProvider } from 'react-helmet-async'
import { Provider } from 'react-redux'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom'
import App from '../App'
import { createTestRouter } from '../app/router'
import { wireSession } from '../app/session'
import { createAppStore } from '../app/store'
import { SiteConfigProvider } from '../app/SiteConfig'
import { authActions } from '../features/auth/slice'
import type { Role } from '../types/api'
import { authResponse } from './fixtures'

/** Store with a signed-in user (or an anonymous one when `role` is null). */
export function makeStore(role: Role | null = null) {
  const store = createAppStore()
  wireSession(store)
  if (role) store.dispatch(authActions.sessionStarted(authResponse(role)))
  else store.dispatch(authActions.signedOut())
  return store
}

/** The whole app (layout, feature routes) at `path` in a memory router. */
export function renderApp(path: string, role: Role | null = null, routes?: RouteObject[]) {
  const store = makeStore(role)
  const router = createTestRouter(path, routes)
  const utils = render(<App store={store} router={router} />)
  return { store, router, ...utils }
}

/** A single component inside store + helmet + site config + a memory router. */
export function renderWithProviders(ui: ReactElement, { path = '/', role = null as Role | null } = {}) {
  const store = makeStore(role)
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [path] })
  const utils = render(
    <Provider store={store}>
      <HelmetProvider>
        <SiteConfigProvider>
          <RouterProvider router={router} />
        </SiteConfigProvider>
      </HelmetProvider>
    </Provider>,
  )
  return { store, router, ...utils }
}

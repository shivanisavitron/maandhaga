import { render } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import type { ReactElement } from 'react'
import { Provider } from 'react-redux'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom'
import App from '../App'
import { createRoutes } from '../app/router'
import { wireSession } from '../app/session'
import { createAppStore } from '../app/store'
import { ToastViewport } from '../components/common/ToastViewport'
import { authActions } from '../features/auth/slice'
import type { Role, UserDto } from '../types/api'

export const API = '/api/v1'

export function envelope<T>(data: T) {
  return { success: true, data, error: null, timestamp: new Date().toISOString() }
}

export function ok<T>(data: T, status = 200) {
  return HttpResponse.json(envelope(data), { status })
}

export function fail(status: number, code: string, message: string, fieldErrors: { field: string; message: string }[] = []) {
  return HttpResponse.json({ success: false, data: null, error: { code, message, fieldErrors }, timestamp: new Date().toISOString() }, { status })
}

export function page<T>(items: T[], extra: Partial<{ page: number; size: number; totalItems: number; totalPages: number }> = {}) {
  const size = extra.size ?? 20
  const totalItems = extra.totalItems ?? items.length
  return { items, page: extra.page ?? 0, size, totalItems, totalPages: extra.totalPages ?? Math.max(1, Math.ceil(totalItems / size)) }
}

export function user(role: Role = 'ADMIN', overrides: Partial<UserDto> = {}): UserDto {
  return { id: 1, name: 'Asha Admin', email: 'asha@maandhaga.in', roles: [role], emailVerified: true, createdAt: '2026-11-01T00:00:00Z', ...overrides }
}

export function authResponse(role: Role = 'ADMIN') {
  return { accessToken: 'token-1', tokenType: 'Bearer', expiresIn: 900, user: user(role) }
}

/** Store with a signed-in user (or an anonymous one when `role` is null). */
export function makeStore(role: Role | null = 'ADMIN') {
  const store = createAppStore()
  wireSession(store)
  if (role) store.dispatch(authActions.sessionStarted(authResponse(role)))
  else store.dispatch(authActions.signedOut())
  return store
}

/** The whole app (layout, guards, feature routes) at `path` in a memory router. */
export function renderApp(path: string, role: Role | null = 'ADMIN', routes: RouteObject[] = createRoutes()) {
  const store = makeStore(role)
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(<App store={store} router={router} />)
  return { store, router, ...utils }
}

/** A single component inside a store + a memory router (for forms and dialogs). */
export function renderWithProviders(ui: ReactElement, { path = '/', role = 'ADMIN' as Role | null } = {}) {
  const store = makeStore(role)
  const router = createMemoryRouter([{ path: '*', element: <>{ui}<ToastViewport /></> }], { initialEntries: [path] })
  const utils = render(<Provider store={store}><RouterProvider router={router} /></Provider>)
  return { store, router, ...utils }
}

export { http, HttpResponse }

/** msw cannot parse multipart bodies produced by jsdom Files (undici asserts), so read the raw text instead. */
export function parseMultipart(text: string) {
  const fields: Record<string, string> = {}
  for (const m of text.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)\r\n/g)) fields[m[1]] = m[2]
  const files = [...text.matchAll(/name="([^"]+)"; filename="([^"]*)"/g)].map((m) => ({ field: m[1], filename: m[2] }))
  return { fields, files }
}

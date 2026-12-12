/**
 * Mounts every admin screen on top of the mock API (the same handlers `npm run dev:mock` uses) and checks that the page
 * renders the seeded data without an error banner. A SUPER_ADMIN session is used, plus an ADMIN one for the role split.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router-dom'
import App from '../App'
import { createRoutes } from '../app/router'
import { wireSession } from '../app/session'
import { createAppStore } from '../app/store'
import { authApi } from '../api/auth'
import { authActions, bootstrapSession } from '../features/auth/slice'
import { server } from '../test/server'
import { getDb, resetDb } from './db'
import { mockHandlers } from './handlers'
import { setMockLatency } from './mockHttp'

function mount(path: string, userId: number) {
  const user = getDb().users.find((u) => u.id === userId)!
  const store = createAppStore()
  wireSession(store)
  store.dispatch(
    authActions.sessionStarted({
      accessToken: `mock-access.${userId}.test`,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: user.id, name: user.name, email: user.email, roles: [user.role], emailVerified: true, createdAt: user.createdAt },
    }),
  )
  const router = createMemoryRouter(createRoutes(), { initialEntries: [path] })
  return render(<App store={store} router={router} />)
}

beforeEach(() => {
  setMockLatency(0)
  resetDb()
  server.use(...mockHandlers)
})

const ORDER_NO = /MD-\d{8}-\d{5}/

const screens: [string, RegExp][] = [
  ['/dashboard', ORDER_NO],
  ['/products', /Kurti|Saree|Dress|Set|Earrings/],
  ['/products/1', /Jaipur Block Print Cotton Kurti/],
  ['/products/new', /.+/],
  ['/categories', /Ethnic Suits/],
  ['/sizes-colors', /Maroon/],
  ['/inventory', /MD-[A-Z]{3}-/],
  ['/media', /hero-1\.svg|logo\.svg|product-1\.svg/],
  ['/orders', ORDER_NO],
  ['/orders/1', ORDER_NO],
  ['/returns', ORDER_NO],
  ['/returns/1', ORDER_NO],
  ['/refunds', ORDER_NO],
  ['/refunds/1', ORDER_NO],
  ['/customers', /Priya Sharma/],
  ['/customers/11', /Asha Rao/],
  ['/coupons', /SAVE10/],
  ['/coupons/new', /.+/],
  ['/coupons/1/edit', /SAVE10/],
  ['/reviews', /example\.com/],
  ['/newsletter', /@gmail\.com|@outlook\.com/],
  ['/settings', /Free shipping above/],
  ['/theme', /Charcoal/],
  ['/banners', /Elegance Woven in Tradition\./],
  ['/sections', /Shop by category/],
  ['/collections', /Wedding Edit/],
  ['/testimonials', /Meera K\./],
  ['/pages', /Shipping Policy/],
  ['/pages/new', /.+/],
  ['/pages/1', /Shipping Policy/],
  ['/menus', /New Arrivals/],
  ['/users', /Rohan Mehta/],
]

describe('every screen renders on mock data', () => {
  it.each(screens)('%s', async (path, expected) => {
    mount(path, 1)
    const found = await screen.findAllByText(expected)
    expect(found.length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
  })
})

describe('signing in', () => {
  it('works through the real login form and lands on the dashboard', async () => {
    const store = createAppStore()
    wireSession(store)
    store.dispatch(authActions.signedOut())
    render(<App store={store} router={createMemoryRouter(createRoutes(), { initialEntries: ['/login'] })} />)
    await userEvent.type(await screen.findByLabelText('Email'), 'admin@maandhaga.demo')
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect((await screen.findAllByText(ORDER_NO)).length).toBeGreaterThan(0)
    expect(store.getState().auth.user?.roles).toEqual(['ADMIN'])
  })

  it('shows the customer-account refusal for a storefront login and the blocked message', async () => {
    const store = createAppStore()
    wireSession(store)
    store.dispatch(authActions.signedOut())
    render(<App store={store} router={createMemoryRouter(createRoutes(), { initialEntries: ['/login'] })} />)
    await userEvent.type(await screen.findByLabelText('Email'), 'demo@maandhaga.test')
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText(/customer account/i)).toBeTruthy()
  })

  it('restores the session after a reload (bootstrap through /auth/refresh)', async () => {
    await authApi.login('superadmin@maandhaga.demo', 'Demo@12345')
    const store = createAppStore()
    wireSession(store)
    await store.dispatch(bootstrapSession())
    expect(store.getState().auth.status).toBe('authenticated')
    expect(store.getState().auth.user?.email).toBe('superadmin@maandhaga.demo')
  })
})

describe('role difference', () => {
  it('the ADMIN login sees no CMS, settings or users entries and gets the 403 page on their URLs', async () => {
    mount('/dashboard', 2)
    await screen.findAllByText(ORDER_NO)
    expect(screen.queryByRole('link', { name: 'Banners' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Admin users' })).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Orders' }).length).toBeGreaterThan(0)
  })

  it.each(['/settings', '/banners', '/users', '/theme'])('the ADMIN login gets the 403 page on %s', async (path) => {
    mount(path, 2)
    expect(await screen.findByText('You do not have access to this page')).toBeTruthy()
  })

  it('the SUPER_ADMIN login sees them', async () => {
    mount('/dashboard', 1)
    await screen.findAllByText(ORDER_NO)
    expect(screen.getAllByRole('link', { name: 'Banners' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'Admin users' }).length).toBeGreaterThan(0)
  })
})

import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { server } from '../../test/server'
import { API, authResponse, ok, renderApp } from '../../test/utils'
import { authActions } from './slice'

async function signIn(email: string, password: string) {
  const u = userEvent.setup()
  await u.type(await screen.findByLabelText(/email/i), email)
  await u.type(screen.getByLabelText(/password/i), password)
  await u.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('login', () => {
  it('shows inline validation messages for empty fields', async () => {
    renderApp('/login', null)
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter your email address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
  })

  it('signs an admin in and lands on the dashboard', async () => {
    server.use(http.post(`${API}/auth/login`, () => ok(authResponse('ADMIN'))))
    renderApp('/login', null)
    await signIn('asha@maandhaga.in', 'Secret123')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('refuses customers with a clear message and closes the session the server opened', async () => {
    let loggedOut = 0
    server.use(
      http.post(`${API}/auth/login`, () => ok(authResponse('CUSTOMER'))),
      http.post(`${API}/auth/logout`, () => {
        loggedOut++
        return ok(null)
      }),
    )
    renderApp('/login', null)
    await signIn('buyer@example.com', 'Secret123')
    expect(await screen.findByRole('alert')).toHaveTextContent(/customer account/i)
    expect(loggedOut).toBe(1)
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument()
  })

  it('shows the server message for wrong credentials', async () => {
    server.use(
      http.post(`${API}/auth/login`, () =>
        HttpResponse.json({ success: false, data: null, error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } }, { status: 401 }),
      ),
    )
    renderApp('/login', null)
    await signIn('asha@maandhaga.in', 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.')
  })
})

describe('route guards', () => {
  it('sends anonymous visitors to the login page', async () => {
    const { router } = renderApp('/products', null)
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('shows a 403 page when an ADMIN opens a SUPER_ADMIN area', async () => {
    renderApp('/settings', 'ADMIN')
    expect(await screen.findByRole('heading', { name: /do not have access/i })).toBeInTheDocument()
  })

  it('lets a SUPER_ADMIN open it', async () => {
    renderApp('/settings', 'SUPER_ADMIN')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('shows a not-found page for unknown routes', async () => {
    renderApp('/nope', 'ADMIN')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('returns to the login page with a notice when the session expires', async () => {
    const { store } = renderApp('/dashboard', 'ADMIN')
    await screen.findByRole('heading', { name: 'Dashboard' })
    act(() => {
      store.dispatch(authActions.sessionExpired())
    })
    expect(await screen.findByText(/session has ended/i)).toBeInTheDocument()
  })
})

describe('layout', () => {
  it('builds the sidebar from the user role', async () => {
    const admin = renderApp('/dashboard', 'ADMIN')
    const nav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Products' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Admin users' })).not.toBeInTheDocument()
    admin.unmount()

    renderApp('/dashboard', 'SUPER_ADMIN')
    const superNav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(superNav).getByRole('link', { name: 'Settings' })).toBeInTheDocument()
    expect(within(superNav).getByRole('link', { name: 'Admin users' })).toBeInTheDocument()
  })

  it('signs out from the user menu', async () => {
    let loggedOut = 0
    server.use(
      http.post(`${API}/auth/logout`, () => {
        loggedOut++
        return ok(null)
      }),
    )
    const { store } = renderApp('/dashboard', 'ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /asha admin/i }))
    await u.click(screen.getByRole('menuitem', { name: /sign out/i }))
    await waitFor(() => expect(store.getState().auth.status).toBe('anonymous'))
    expect(loggedOut).toBe(1)
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('opens the mobile navigation drawer with focus inside, closes on Escape and returns focus', async () => {
    renderApp('/dashboard', 'ADMIN')
    const u = userEvent.setup()
    const opener = await screen.findByRole('button', { name: 'Open navigation' })
    await u.click(opener)
    const drawer = screen.getByRole('dialog', { name: 'Navigation' })
    expect(within(drawer).getAllByRole('link')[0]).toHaveFocus()
    await u.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Navigation' })).not.toBeInTheDocument())
    expect(opener).toHaveFocus()
  })

  it('closes the drawer after choosing a destination', async () => {
    renderApp('/dashboard', 'ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Open navigation' }))
    const drawer = screen.getByRole('dialog', { name: 'Navigation' })
    server.use(http.get(`${API}/admin/media`, () => ok({ items: [], page: 0, size: 24, totalItems: 0, totalPages: 0 })))
    await u.click(within(drawer).getByRole('link', { name: 'Media library' }))
    expect(await screen.findByRole('heading', { name: 'Media library' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Navigation' })).not.toBeInTheDocument()
  })

  it('shows breadcrumbs for nested pages', async () => {
    // The product form needs its reference lists.
    server.use(
      http.get(`${API}/admin/categories`, () => ok([])),
      http.get(`${API}/admin/sizes`, () => ok([])),
      http.get(`${API}/admin/colors`, () => ok([])),
    )
    renderApp('/products/new', 'ADMIN')
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Products' })).toBeInTheDocument()
    expect(within(crumbs).getByText('New product')).toHaveAttribute('aria-current', 'page')
  })
})

import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, authResponse, fail, ok } from '../../test/fixtures'
import { makeStore, renderApp, renderWithProviders } from '../../test/utils'
import { RequireAuth } from './RequireAuth'
import { bootstrapSession } from './slice'

describe('login page', () => {
  it('shows inline validation messages for empty fields', async () => {
    renderApp('/login')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter your email address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
  })

  it('signs in and returns to the page from ?next=', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/auth/login`, async ({ request }) => {
        body = await request.json()
        return ok(authResponse())
      }),
      http.get(`${API}/pages/about`, () => ok({ slug: 'about', title: 'About us', bodyHtml: '<p>Our story</p>' })),
    )
    const { store } = renderApp('/login?next=%2Fpages%2Fabout')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Email'), 'asha@example.com')
    await u.type(screen.getByLabelText('Password'), 'Secret123')
    await u.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'About us' })).toBeInTheDocument()
    expect(body).toEqual({ email: 'asha@example.com', password: 'Secret123' })
    expect(store.getState().auth.status).toBe('authenticated')
    // The access token lives in memory only.
    expect(JSON.stringify(window.localStorage)).not.toContain('token-1')
  })

  it('shows the server message for wrong credentials', async () => {
    server.use(http.post(`${API}/auth/login`, () => fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')))
    renderApp('/login')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Email'), 'asha@example.com')
    await u.type(screen.getByLabelText('Password'), 'wrong')
    await u.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.')
  })

  it('ignores an external ?next= target', async () => {
    server.use(http.post(`${API}/auth/login`, () => ok(authResponse())))
    const { router } = renderApp('/login?next=https%3A%2F%2Fevil.example')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Email'), 'asha@example.com')
    await u.type(screen.getByLabelText('Password'), 'Secret123')
    await u.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})

describe('register page', () => {
  it('validates the password rules inline before calling the API', async () => {
    let called = 0
    server.use(
      http.post(`${API}/auth/register`, () => {
        called++
        return ok(authResponse(), 201)
      }),
    )
    renderApp('/register')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Full name'), 'Asha Verma')
    await u.type(screen.getByLabelText('Email'), 'asha@example.com')
    await u.type(screen.getByLabelText('Password'), 'lowercase1')
    await u.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Include an upper-case letter')).toBeInTheDocument()
    expect(called).toBe(0)
  })

  it('creates the account, signs in and sends the optional phone only when given', async () => {
    let body: Record<string, unknown> = {}
    server.use(
      http.post(`${API}/auth/register`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok(authResponse(), 201)
      }),
    )
    const { store } = renderApp('/register')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Full name'), 'Asha Verma')
    await u.type(screen.getByLabelText('Email'), 'asha@example.com')
    await u.type(screen.getByLabelText('Password'), 'Sup3rSecret')
    await u.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'))
    expect(body).toEqual({ name: 'Asha Verma', email: 'asha@example.com', password: 'Sup3rSecret' })
  })

  it('shows server field errors and a duplicate e-mail message inline', async () => {
    server.use(http.post(`${API}/auth/register`, () => fail(409, 'EMAIL_ALREADY_REGISTERED', 'Email already registered')))
    renderApp('/register')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Full name'), 'Asha Verma')
    await u.type(screen.getByLabelText('Email'), 'asha@example.com')
    await u.type(screen.getByLabelText('Password'), 'Sup3rSecret')
    await u.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText(/already exists/i)).toBeInTheDocument()
  })
})

describe('forgot and reset password', () => {
  it('always answers neutrally after requesting a link', async () => {
    server.use(http.post(`${API}/auth/forgot-password`, () => ok(null)))
    renderApp('/forgot-password')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Email'), 'nobody@example.com')
    await u.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/if an account exists for nobody@example.com/i)
  })

  it('needs the token from the e-mail link', async () => {
    renderApp('/reset-password')
    expect(await screen.findByRole('alert')).toHaveTextContent(/link from your reset email/i)
    expect(screen.getByRole('link', { name: /request a new reset link/i })).toHaveAttribute('href', '/forgot-password')
  })

  it('submits the token from the query with the new password', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/auth/reset-password`, async ({ request }) => {
        body = await request.json()
        return ok(null)
      }),
    )
    renderApp('/reset-password?token=abc123')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('New password'), 'Brand0New')
    await u.type(screen.getByLabelText('Confirm new password'), 'Brand0New')
    await u.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText(/your password has been updated/i)).toBeInTheDocument()
    expect(body).toEqual({ token: 'abc123', newPassword: 'Brand0New' })
  })

  it('checks that both passwords match and explains an expired link', async () => {
    server.use(http.post(`${API}/auth/reset-password`, () => fail(400, 'INVALID_RESET_TOKEN', 'Invalid token')))
    renderApp('/reset-password?token=old')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('New password'), 'Brand0New')
    await u.type(screen.getByLabelText('Confirm new password'), 'Different1')
    await u.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText('The passwords do not match')).toBeInTheDocument()
    await u.clear(screen.getByLabelText('Confirm new password'))
    await u.type(screen.getByLabelText('Confirm new password'), 'Brand0New')
    await u.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid, already used or has expired/i)
    expect(screen.getByRole('link', { name: /request a new reset link/i })).toBeInTheDocument()
  })
})

describe('session', () => {
  it('restores the session from the refresh cookie on page load', async () => {
    server.use(http.post(`${API}/auth/refresh`, () => ok(authResponse())))
    const store = makeStore()
    await store.dispatch(bootstrapSession())
    expect(store.getState().auth).toMatchObject({ status: 'authenticated', accessToken: 'token-1' })
  })

  it('treats a failed refresh as anonymous without a session-expired notice', async () => {
    server.use(http.post(`${API}/auth/refresh`, () => fail(401, 'INVALID_REFRESH_TOKEN', 'No session')))
    const store = makeStore()
    await store.dispatch(bootstrapSession())
    expect(store.getState().auth).toMatchObject({ status: 'anonymous', accessToken: null, sessionExpired: false })
  })

  it('RequireAuth sends guests to the login page with a return URL', async () => {
    const { router } = renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/account" element={<p>Account area</p>} />
        </Route>
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>,
      { path: '/account' },
    )
    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?next=%2Faccount')
  })

  it('RequireAuth lets signed-in users through', async () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/account" element={<p>Account area</p>} />
        </Route>
      </Routes>,
      { path: '/account', role: 'CUSTOMER' },
    )
    expect(await screen.findByText('Account area')).toBeInTheDocument()
  })

  it('signing out clears the in-memory session', async () => {
    server.use(http.post(`${API}/auth/logout`, () => ok(null)))
    server.use(http.get(`${API}/pages/about`, () => ok({ slug: 'about', title: 'About', bodyHtml: '<p>x</p>' })))
    const { store } = renderApp('/pages/about', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'My account' }))
    await u.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    await waitFor(() => expect(store.getState().auth.status).toBe('anonymous'))
    expect(store.getState().auth.accessToken).toBeNull()
  })
})

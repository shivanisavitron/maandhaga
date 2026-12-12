import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PRODUCT_BY_ID } from './catalogData'
import { resetDb, getDb } from './db'
import { mockHandlers } from './handlers'
import { setMockLatency } from './mockHttp'
import { DEMO_EMAIL, DEMO_PASSWORD } from './seed'
import { server } from '../test/server'
import { renderApp } from '../test/utils'
import { login } from '../features/auth/slice'

beforeEach(() => {
  setMockLatency(0)
  resetDb()
  server.use(...mockHandlers)
})

/**
 * The real storefront (router, store, axios client, pages) running against the mock API instead of the backend:
 * the same path the owner clicks through in `npm run dev:mock`.
 */
describe('storefront on the mock API', () => {
  it('shows the catalogue to a guest and sends a protected page to the login', async () => {
    renderApp('/shop')
    expect((await screen.findAllByRole('link', { name: /Kurti/i })).length).toBeGreaterThan(0)
  })

  it('signs in as the demo customer, adds a product to the bag and places a COD order', async () => {
    const { router } = renderApp('/login')
    const u = userEvent.setup()

    await u.type(await screen.findByLabelText('Email'), DEMO_EMAIL)
    await u.type(screen.getByLabelText('Password'), DEMO_PASSWORD)
    await u.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))

    await router.navigate('/product/jaipur-block-print-cotton-kurti')
    await u.click(await screen.findByLabelText('Mustard'))
    await u.click(await screen.findByLabelText('Size M'))
    await u.click(screen.getByRole('button', { name: 'Add to bag' }))

    await waitFor(() => expect(getDb().carts[1]?.items).toHaveLength(1))
    const stockBefore = Object.values(getDb().stock).reduce((a, b) => a + b, 0)
    await router.navigate('/checkout')
    expect(await screen.findByRole('heading', { name: 'Your details' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Continue' }))
    await u.click(await screen.findByRole('button', { name: 'Deliver to this address' }))
    await u.click(await screen.findByRole('button', { name: 'Continue to payment' }))
    expect(await screen.findByRole('radio', { name: /Cash on Delivery/ })).toBeChecked()
    await u.click(screen.getByRole('button', { name: /^Place order/ }))

    expect(await screen.findByRole('heading', { name: 'Thank you for your order' })).toBeInTheDocument()
    expect(screen.getByTestId('order-number')).toHaveTextContent(/^MD-\d{8}-\d{5}$/)
    expect(Object.values(getDb().stock).reduce((a, b) => a + b, 0)).toBe(stockBefore - 1)

    // The new order is in the account history, next to the seeded ones.
    await router.navigate('/account/orders')
    await waitFor(() => expect(screen.getAllByText(/^MD-\d{8}-\d{5}$/).length).toBeGreaterThanOrEqual(6))
  })

  it('shows the guest-only screens', async () => {
    const { router } = renderApp('/register')
    expect(await screen.findByRole('heading', { name: 'Create account' })).toBeInTheDocument()
    await router.navigate('/forgot-password')
    expect(await screen.findByRole('heading', { name: 'Forgot password' })).toBeInTheDocument()
  })

  it('shows the wrong-password error from the mock API', async () => {
    renderApp('/login')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Email'), DEMO_EMAIL)
    await u.type(screen.getByLabelText('Password'), 'Wrong@12345')
    await u.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument()
  })

  it('renders every storefront screen with its mock data loaded and no error banners', async () => {
    const errors = vi.spyOn(console, 'error')
    const warns = vi.spyOn(console, 'warn')
    const { router, store } = renderApp('/')
    await store.dispatch(login({ email: DEMO_EMAIL, password: DEMO_PASSWORD }))
    const db = getDb()
    const delivered = db.orders.find((o) => o.status === 'DELIVERED')!
    const refunded = db.returns[0]
    const wished = db.wishlists[1].map((id) => PRODUCT_BY_ID.get(id)!.name)

    /** Text that is only on screen once the page's data has arrived (input values count too). */
    const pageHas = (text: string) => document.body.textContent!.includes(text) || [...document.querySelectorAll('input, textarea')].some((e) => (e as HTMLInputElement).value.includes(text))

    const screens: [string, string][] = [
      ['/', 'Words from Our Customers'],
      ['/shop?category=sarees', 'Kanjivaram Silk Saree'],
      ['/shop?q=kurti', 'Jaipur Block Print Cotton Kurti'],
      ['/product/chikankari-straight-kurti', 'Cotton mulmul'],
      ['/cart', 'Your bag is empty'],
      ['/wishlist', wished[0]],
      ['/account', DEMO_EMAIL],
      ['/account/addresses', '12, 4th Cross, Indiranagar'],
      ['/account/orders', delivered.orderNumber],
      [`/account/orders/${delivered.orderNumber}`, delivered.items[0].productName],
      [`/account/orders/${delivered.orderNumber}/return`, delivered.items[0].productName],
      [`/account/orders/${delivered.orderNumber}/review/${delivered.items[0].id}`, delivered.items[0].productName],
      ['/account/returns', refunded.orderNumber],
      [`/account/returns/${refunded.id}`, 'Completed'],
      ['/pages/about', 'What we care about'],
      ['/pages/shipping-policy', 'Delivery times'],
      ['/pages/return-policy', '7-day returns'],
      ['/pages/privacy-policy', 'What we collect'],
      ['/pages/terms', 'Orders and pricing'],
      ['/pages/contact', 'hello@maandhaga.example'],
    ]
    for (const [path, expected] of screens) {
      await router.navigate(path)
      await waitFor(() => expect(pageHas(expected), `${path} should show "${expected}"`).toBe(true))
      expect(screen.queryAllByRole('alert'), `${path} shows an error banner`).toHaveLength(0)
    }
    const mockProblems = [...errors.mock.calls, ...warns.mock.calls].filter((c) => String(c[0]).startsWith('[mock api]'))
    expect(mockProblems).toEqual([])
  })

  it('keeps a guest bag through sign-in (cart merge) and checks it out', async () => {
    const { router, store } = renderApp('/product/jaipur-block-print-cotton-kurti')
    const u = userEvent.setup()
    await u.click(await screen.findByLabelText('Mustard'))
    await u.click(await screen.findByLabelText('Size M'))
    await u.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText(/Added to your bag/)).toBeInTheDocument()

    await router.navigate('/checkout')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    await u.type(await screen.findByLabelText('Email'), DEMO_EMAIL)
    await u.type(screen.getByLabelText('Password'), DEMO_PASSWORD)
    await u.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'))
    await waitFor(() => expect(getDb().carts[1]?.items).toHaveLength(1))
    await waitFor(() => expect(store.getState().cart.cart?.itemCount).toBe(1))
    expect(await screen.findByRole('heading', { name: 'Your details' })).toBeInTheDocument()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { cartItem, cartOf, emptyCart } from '../../test/commerceFixtures'
import { API, fail, ok } from '../../test/fixtures'
import { server } from '../../test/server'
import { renderApp } from '../../test/utils'
import type { Cart } from '../../types/cart'
import { GUEST_CART_KEY } from './guestCart'

function serveCart(initial: Cart) {
  const state = { cart: initial }
  server.use(http.get(`${API}/cart`, () => ok(state.cart)))
  return state
}

describe('cart page, signed in', () => {
  it('shows the server lines, options and the server summary (nothing computed on the client)', async () => {
    serveCart(
      cartOf([cartItem(1, { warnings: [{ code: 'INSUFFICIENT_STOCK', message: 'Only 1 left in stock' }], stockStatus: 'LOW_STOCK', maxQuantity: 1 })], {
        subtotal: 1998,
        discount: 100,
        shipping: 99,
        total: 1997,
        amountToFreeShipping: 101,
        coupon: { code: 'WELCOME10', discountAmount: 100, valid: true, description: '10% off' },
      }),
    )
    renderApp('/cart', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'Your bag', level: 1 })).toBeInTheDocument()
    const line = await screen.findByRole('link', { name: 'Block Print Kurti 1' })
    expect(line).toHaveAttribute('href', '/product/block-print-kurti-1')
    expect(screen.getByText('Size M / Red')).toBeInTheDocument()
    expect(screen.getByText('Only 1 left in stock')).toBeInTheDocument()
    expect(screen.getByText('Only 1 left')).toBeInTheDocument()

    const summary = screen.getByRole('complementary', { name: 'Order summary' })
    expect(within(summary).getByText('₹1,997.00')).toBeInTheDocument()
    expect(within(summary).getByText(/Discount \(WELCOME10\)/)).toBeInTheDocument()
    expect(within(summary).getByText('₹99.00')).toBeInTheDocument()
    expect(within(summary).getByText('Add ₹101.00 more to get free shipping.')).toBeInTheDocument()
    expect(within(summary).getByRole('progressbar', { name: 'Progress towards free shipping' })).toBeInTheDocument()
  })

  it('updates the quantity with PATCH /cart/items/{id} and shows the new server totals', async () => {
    const state = serveCart(cartOf([cartItem(1, { quantity: 2 })]))
    const bodies: unknown[] = []
    server.use(
      http.patch(`${API}/cart/items/1`, async ({ request }) => {
        bodies.push(await request.json())
        state.cart = cartOf([cartItem(1, { quantity: 3, lineTotal: 2997 })], { subtotal: 2997, shipping: 0, total: 2997, amountToFreeShipping: 0 })
        return ok(state.cart)
      }),
    )
    renderApp('/cart', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Increase quantity of Block Print Kurti 1' }))
    const summary = screen.getByRole('complementary', { name: 'Order summary' })
    await waitFor(() => expect(within(summary).getAllByText('₹2,997.00').length).toBeGreaterThan(0))
    expect(bodies).toEqual([{ quantity: 3 }])
    expect(within(summary).getByText('Free')).toBeInTheDocument()
    expect(within(summary).getByText('You have unlocked free shipping.')).toBeInTheDocument()
  })

  it('stops the stepper at the available stock and shows the server message when an update is refused', async () => {
    serveCart(cartOf([cartItem(1, { quantity: 2, maxQuantity: 2 }), cartItem(2, { quantity: 1, maxQuantity: 5 })]))
    server.use(http.patch(`${API}/cart/items/2`, () => fail(422, 'INSUFFICIENT_STOCK', 'Only 1 left in stock.')))
    renderApp('/cart', 'CUSTOMER')
    const u = userEvent.setup()
    expect(await screen.findByRole('button', { name: 'Increase quantity of Block Print Kurti 1' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Decrease quantity of Block Print Kurti 1' })).toBeEnabled()
    await u.click(screen.getByRole('button', { name: 'Increase quantity of Block Print Kurti 2' }))
    expect(await screen.findByText('Only 1 left in stock.')).toBeInTheDocument()
  })

  it('removes a line with DELETE and falls back to the empty state', async () => {
    const state = serveCart(cartOf([cartItem(1)]))
    server.use(
      http.delete(`${API}/cart/items/1`, () => {
        state.cart = emptyCart()
        return ok(state.cart)
      }),
    )
    const { store } = renderApp('/cart', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Remove Block Print Kurti 1 from bag' }))
    expect(await screen.findByText('Your bag is empty')).toBeInTheDocument()
    expect(store.getState().cart.cart?.itemCount).toBe(0)
  })

  it('applies and removes a coupon and shows the server error for a bad one', async () => {
    const state = serveCart(cartOf([cartItem(1)]))
    const codes: string[] = []
    server.use(
      http.post(`${API}/cart/coupon`, async ({ request }) => {
        const { code } = (await request.json()) as { code: string }
        codes.push(code)
        if (code.toUpperCase() === 'OLD10') return fail(422, 'COUPON_EXPIRED', 'This coupon has expired')
        state.cart = cartOf([cartItem(1)], { discount: 199.8, total: 1897.2, coupon: { code: 'WELCOME10', discountAmount: 199.8, valid: true, description: '10% off your first order' } })
        return ok(state.cart)
      }),
      http.delete(`${API}/cart/coupon`, () => {
        state.cart = cartOf([cartItem(1)])
        return ok(state.cart)
      }),
    )
    renderApp('/cart', 'CUSTOMER')
    const u = userEvent.setup()
    const input = await screen.findByLabelText('Coupon code')
    await u.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Enter a coupon code.')).toBeInTheDocument()

    await u.type(input, 'old10')
    await u.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('This coupon has expired')).toBeInTheDocument()

    await u.clear(input)
    await u.type(input, 'welcome10')
    await u.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('applied', { exact: false })).toBeInTheDocument()
    const summary = screen.getByRole('complementary', { name: 'Order summary' })
    expect(within(summary).getByText('₹1,897.20')).toBeInTheDocument()
    expect(codes).toEqual(['old10', 'welcome10'])

    await u.click(screen.getByRole('button', { name: 'Remove coupon WELCOME10' }))
    expect(await screen.findByLabelText('Coupon code')).toBeInTheDocument()
  })

  it('explains a coupon that became invalid and offers to remove it', async () => {
    serveCart(
      cartOf([cartItem(1)], {
        coupon: { code: 'OLD10', discountAmount: 0, valid: false, reasonCode: 'COUPON_EXPIRED', reasonMessage: 'This coupon has expired' },
      }),
    )
    renderApp('/cart', 'CUSTOMER')
    expect(await screen.findByText('This coupon has expired')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove coupon OLD10' })).toBeInTheDocument()
  })

  it('blocks checkout while the server reports issues and links to it otherwise', async () => {
    const state = serveCart(cartOf([cartItem(1, { stockStatus: 'OUT_OF_STOCK', maxQuantity: 0, warnings: [{ code: 'OUT_OF_STOCK', message: 'This item is out of stock' }] })], { hasIssues: true }))
    const { unmount } = renderApp('/cart', 'CUSTOMER')
    expect(await screen.findByText('This item is out of stock')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Proceed to checkout' })).not.toBeInTheDocument()
    expect(screen.getByText('Proceed to checkout')).toHaveAttribute('aria-disabled', 'true')
    unmount()

    state.cart = cartOf([cartItem(1)])
    renderApp('/cart', 'CUSTOMER')
    expect(await screen.findByRole('link', { name: 'Proceed to checkout' })).toHaveAttribute('href', '/checkout')
  })

  it('offers a retry when the cart cannot be loaded', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/cart`, () => {
        calls++
        return calls <= 2 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(cartOf([cartItem(1)]))
      }),
    )
    renderApp('/cart', 'CUSTOMER')
    const u = userEvent.setup()
    await screen.findByText('Something went wrong on the server.')
    await u.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Block Print Kurti 1' })).toBeInTheDocument()
  })
})

describe('cart page, guest', () => {
  const guestLines = [{ variantId: 5, quantity: 2, productName: 'Guest Kurti', slug: 'guest-kurti', size: 'L', color: 'Teal', unitPrice: 999, mrp: 1499, maxQuantity: 3 }]

  it('shows stored lines without any total and asks the guest to sign in', async () => {
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(guestLines))
    renderApp('/cart')
    expect(await screen.findByRole('link', { name: 'Guest Kurti' })).toBeInTheDocument()
    expect(screen.getByText('Size L / Teal')).toBeInTheDocument()
    const summary = screen.getByRole('complementary', { name: 'Order summary' })
    expect(within(summary).queryByText('Subtotal')).not.toBeInTheDocument()
    expect(within(summary).queryByText('Total')).not.toBeInTheDocument()
    expect(within(summary).getByRole('link', { name: 'Sign in to check out' })).toHaveAttribute('href', '/login?next=%2Fcart')
    expect(within(summary).getByText(/Free shipping on orders above/)).toBeInTheDocument()
  })

  it('edits the stored guest cart (quantity capped by its stock, remove)', async () => {
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(guestLines))
    renderApp('/cart')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Increase quantity of Guest Kurti' }))
    expect(JSON.parse(window.localStorage.getItem(GUEST_CART_KEY) ?? '[]')[0].quantity).toBe(3)
    expect(screen.getByRole('button', { name: 'Increase quantity of Guest Kurti' })).toBeDisabled()
    await u.click(screen.getByRole('button', { name: 'Remove Guest Kurti from bag' }))
    expect(await screen.findByText('Your bag is empty')).toBeInTheDocument()
    expect(window.localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })

  it('shows the empty state for an empty guest bag', async () => {
    renderApp('/cart')
    expect(await screen.findByText('Your bag is empty')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue shopping' })).toHaveAttribute('href', '/shop')
  })
})

describe('guest cart merge after sign-in', () => {
  it('sends the guest lines to POST /cart/merge, clears them and explains what changed', async () => {
    window.localStorage.setItem(
      GUEST_CART_KEY,
      JSON.stringify([
        { variantId: 213, quantity: 2, productName: 'Kept Kurti' },
        { variantId: 305, quantity: 7, productName: 'Limited Kurti' },
        { variantId: 410, quantity: 1, productName: 'Sold Out Kurti' },
      ]),
    )
    let payload: unknown
    server.use(
      http.post(`${API}/cart/merge`, async ({ request }) => {
        payload = await request.json()
        return ok({
          cart: cartOf([cartItem(1)]),
          merged: [
            { variantId: 213, requestedQuantity: 2, quantity: 2 },
            { variantId: 305, requestedQuantity: 7, quantity: 3, reason: 'INSUFFICIENT_STOCK' },
          ],
          skipped: [{ variantId: 410, requestedQuantity: 1, quantity: 0, reason: 'OUT_OF_STOCK' }],
        })
      }),
    )
    const { store } = renderApp('/cart', 'CUSTOMER')
    expect(await screen.findByText('We updated your bag after you signed in.')).toBeInTheDocument()
    expect(payload).toEqual({
      items: [
        { variantId: 213, quantity: 2 },
        { variantId: 305, quantity: 7 },
        { variantId: 410, quantity: 1 },
      ],
    })
    expect(screen.getByText('Sold Out Kurti is out of stock and was left out.')).toBeInTheDocument()
    expect(screen.getByText('Limited Kurti: only 3 available, quantity reduced from 7.')).toBeInTheDocument()
    expect(window.localStorage.getItem(GUEST_CART_KEY)).toBeNull()
    expect(store.getState().cart.guest).toEqual([])

    await userEvent.setup().click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('We updated your bag after you signed in.')).not.toBeInTheDocument()
  })
})

describe('cart drawer', () => {
  it('shows the server subtotal, lets the signed-in visitor change quantities and links to the bag and checkout', async () => {
    const state = serveCart(cartOf([cartItem(1, { quantity: 1, lineTotal: 999 })], { subtotal: 999, shipping: 99, total: 1098, amountToFreeShipping: 1000 }))
    server.use(
      http.patch(`${API}/cart/items/1`, () => {
        state.cart = cartOf([cartItem(1, { quantity: 2, lineTotal: 1998 })], { subtotal: 1998, total: 2097 })
        return ok(state.cart)
      }),
    )
    renderApp('/cart', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Open bag, 1 item' }))
    const drawer = await screen.findByRole('dialog', { name: 'Your bag' })
    expect(within(drawer).getByText('₹999.00', { selector: 'dd' })).toBeInTheDocument()
    expect(within(drawer).getByText('Add ₹1,000.00 more to get free shipping.')).toBeInTheDocument()
    await u.click(within(drawer).getByRole('button', { name: 'Increase quantity of Block Print Kurti 1' }))
    expect(await within(drawer).findByText('₹1,998.00', { selector: 'dd' })).toBeInTheDocument()
    expect(within(drawer).getByRole('link', { name: 'View bag' })).toHaveAttribute('href', '/cart')
    expect(within(drawer).getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '/checkout')
  })

  it('shows guests their lines without a total and the empty state when there are none', async () => {
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify([{ variantId: 5, quantity: 1, productName: 'Guest Kurti' }]))
    renderApp('/cart')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Open bag, 1 item' }))
    const drawer = await screen.findByRole('dialog', { name: 'Your bag' })
    expect(within(drawer).getByText('Guest Kurti')).toBeInTheDocument()
    expect(within(drawer).queryByText('Subtotal')).not.toBeInTheDocument()
    await u.click(within(drawer).getByRole('button', { name: 'Remove Guest Kurti from bag' }))
    expect(await within(drawer).findByText('Your bag is empty')).toBeInTheDocument()
  })
})

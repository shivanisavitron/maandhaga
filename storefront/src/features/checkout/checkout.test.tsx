import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { address, cartItem, cartOf, emptyCart, orderOf, quoteOf } from '../../test/commerceFixtures'
import { mockSiteConfig } from '../../test/defaults'
import { API, fail, ok, siteConfig } from '../../test/fixtures'
import { server } from '../../test/server'
import { makeStore, renderApp } from '../../test/utils'
import { checkoutActions, placeOrder } from './slice'
import type { Address, PaymentOption, Quote } from '../../types/checkout'

type UserEv = ReturnType<typeof userEvent.setup>

interface Harness {
  addresses: Address[]
  quote: Quote
  quoteBodies: unknown[]
  cartReads: number
  cartAfterOrder: boolean
  orders: { body: unknown; key: string | null }[]
  orderResponder: (n: number) => Response | Promise<Response>
}

/** Registers the endpoints a checkout needs; every test tweaks the returned state. */
function serveCheckout(overrides: Partial<Harness> = {}): Harness {
  const h: Harness = {
    addresses: [address(1), address(2, { fullName: 'Meera Rao', line1: '4 Park Street', city: 'Kolkata', state: 'West Bengal', pincode: '700016', isDefault: false })],
    quote: quoteOf(),
    quoteBodies: [],
    cartReads: 0,
    cartAfterOrder: false,
    orders: [],
    orderResponder: () => ok(orderOf(), 201),
    ...overrides,
  }
  server.use(
    http.get(`${API}/me/addresses`, () => ok(h.addresses)),
    http.post(`${API}/checkout/quote`, async ({ request }) => {
      h.quoteBodies.push(await request.json())
      return ok(h.quote)
    }),
    http.get(`${API}/cart`, () => {
      h.cartReads++
      return ok(h.cartAfterOrder ? emptyCart() : cartOf([cartItem(1)]))
    }),
    http.post(`${API}/checkout`, async ({ request }) => {
      h.orders.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') })
      const answer = await h.orderResponder(h.orders.length)
      if (answer.status < 300) h.cartAfterOrder = true
      return answer
    }),
  )
  return h
}

async function toPayment(u: UserEv) {
  await u.click(await screen.findByRole('button', { name: 'Continue' }))
  const deliver = await screen.findByRole('button', { name: 'Deliver to this address' })
  await waitFor(() => expect(deliver).toBeEnabled())
  await u.click(deliver)
  await u.click(await screen.findByRole('button', { name: 'Continue to payment' }))
  return screen.findByRole('radio', { name: /Cash on Delivery/ })
}

const placeButton = () => screen.getByRole('button', { name: /^Place order/ })

describe('checkout access', () => {
  it('sends guests to the login page and brings them back to checkout', async () => {
    const { router } = renderApp('/checkout')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.search).toBe('?next=%2Fcheckout')
  })
})

describe('checkout flow', () => {
  it('walks details, address, review and payment, then places the order with an Idempotency-Key', async () => {
    const h = serveCheckout()
    const { router, store } = renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()

    // 1. Details: account name and email, read only.
    expect(await screen.findByRole('heading', { name: 'Your details' })).toBeInTheDocument()
    expect(screen.getByText('asha@example.com')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Continue' }))

    // 2. Address: the default one is preselected.
    const first = await screen.findByRole('radio', { name: /Asha Verma/ })
    expect(first).toBeChecked()
    await u.click(await screen.findByRole('radio', { name: /Meera Rao/ }))
    await u.click(screen.getByRole('radio', { name: /Asha Verma/ }))
    await u.click(screen.getByRole('button', { name: 'Deliver to this address' }))

    // 3. Review: totals come from the quote.
    const summary = await screen.findByRole('region', { name: 'Order summary' })
    expect(within(summary).getByText('₹2,146.00')).toBeInTheDocument()
    expect(within(summary).getByText('Cash on delivery fee')).toBeInTheDocument()
    expect(within(summary).getByText('Block Print Kurti 1')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Continue to payment' }))

    // 4. Payment: only COD, selected; add a note and place the order.
    const cod = await screen.findByRole('radio', { name: /Cash on Delivery/ })
    expect(cod).toBeChecked()
    expect(screen.queryByRole('radio', { name: /online/i })).not.toBeInTheDocument()
    await u.type(screen.getByLabelText('Delivery note (optional)'), 'Call before delivery')
    await u.click(placeButton())

    expect(await screen.findByRole('heading', { name: 'Thank you for your order' })).toBeInTheDocument()
    expect(screen.getByTestId('order-number')).toHaveTextContent('MD-20261120-48213')
    expect(screen.getByText(/Cash on delivery\. Please keep ₹2,146\.00 ready/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/checkout/confirmation/MD-20261120-48213')

    expect(h.orders).toHaveLength(1)
    expect(h.orders[0].body).toEqual({ addressId: 1, paymentMethod: 'COD', customerNote: 'Call before delivery' })
    expect(h.orders[0].key).toMatch(/^[A-Za-z0-9._:-]{1,100}$/)
    // The quote was asked for the chosen address and method, and never carried prices.
    expect(h.quoteBodies.at(-1)).toEqual({ addressId: 1, paymentMethod: 'COD' })
    // The server emptied the cart: the bag is re-read so the badge is right.
    await waitFor(() => expect(store.getState().cart.cart?.itemCount).toBe(0))
    expect(store.getState().checkout.attempt).toBeNull()
  })

  it('shows the empty state when the bag is empty', async () => {
    serveCheckout({ quote: quoteOf({ items: [], itemCount: 0, subtotal: 0, total: 0, canPlaceOrder: false, blockers: [{ code: 'CART_EMPTY', message: 'Your bag is empty' }] }) })
    renderApp('/checkout', 'CUSTOMER')
    expect(await screen.findByText('Your bag is empty')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue shopping' })).toHaveAttribute('href', '/shop')
  })

  it('offers a retry when the quote cannot be loaded', async () => {
    const h = serveCheckout()
    let failing = true
    server.use(
      http.post(`${API}/checkout/quote`, async ({ request }) => {
        h.quoteBodies.push(await request.json())
        return failing ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(h.quote)
      }),
    )
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await screen.findByText('Something went wrong on the server.')
    failing = false
    await u.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('₹2,146.00')).toBeInTheDocument()
  })
})

describe('delivery address form', () => {
  it('validates inline: required fields, Indian mobile number, 6-digit pincode', async () => {
    serveCheckout({ addresses: [] })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Continue' }))
    const form = await screen.findByRole('form', { name: 'New delivery address' })

    await u.clear(within(form).getByLabelText('Full name'))
    await u.click(within(form).getByRole('button', { name: 'Save address' }))
    expect(await within(form).findByText('Enter the recipient name')).toBeInTheDocument()
    expect(within(form).getByText('Enter a mobile number')).toBeInTheDocument()
    expect(within(form).getByText('Enter the house number and street')).toBeInTheDocument()
    expect(within(form).getByText('Enter the city')).toBeInTheDocument()
    expect(within(form).getByText('Select a state')).toBeInTheDocument()
    expect(within(form).getByText('Enter the PIN code')).toBeInTheDocument()

    await u.type(within(form).getByLabelText('Mobile number'), '12345')
    await u.type(within(form).getByLabelText('PIN code'), '012345')
    await u.click(within(form).getByRole('button', { name: 'Save address' }))
    expect(await within(form).findByText('Enter a valid 10-digit Indian mobile number')).toBeInTheDocument()
    expect(within(form).getByText('Enter a valid 6-digit PIN code')).toBeInTheDocument()
  })

  it('saves a valid address (bare phone digits), selects it and moves on to the review', async () => {
    const h = serveCheckout({ addresses: [] })
    const posted: unknown[] = []
    server.use(
      http.post(`${API}/me/addresses`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        posted.push(body)
        const saved = address(5, { ...(body as Partial<Address>), isDefault: true })
        h.addresses = [saved]
        return ok(saved, 201)
      }),
    )
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Continue' }))
    const form = await screen.findByRole('form', { name: 'New delivery address' })
    await u.type(within(form).getByLabelText('Mobile number'), '+91 98765 43210')
    await u.type(within(form).getByLabelText('Address line 1'), '12 MG Road')
    await u.type(within(form).getByLabelText('City'), 'Jaipur')
    await u.selectOptions(within(form).getByLabelText('State'), 'Rajasthan')
    await u.type(within(form).getByLabelText('PIN code'), '302001')
    await u.click(within(form).getByRole('button', { name: 'Save address' }))

    expect(await screen.findByRole('button', { name: 'Continue to payment' })).toBeInTheDocument()
    expect(posted).toEqual([
      { fullName: 'Asha Verma', phone: '9876543210', line1: '12 MG Road', city: 'Jaipur', state: 'Rajasthan', pincode: '302001', type: 'HOME', isDefault: true },
    ])
    // The new address is the one the quote is asked about.
    await waitFor(() => expect(h.quoteBodies.at(-1)).toEqual({ addressId: 5, paymentMethod: 'COD' }))
  })

  it('shows the server field errors under the right field', async () => {
    serveCheckout({ addresses: [] })
    server.use(http.post(`${API}/me/addresses`, () => fail(400, 'VALIDATION_FAILED', 'Validation failed', [{ field: 'pincode', message: 'PIN code is not serviceable' }])))
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Continue' }))
    const form = await screen.findByRole('form', { name: 'New delivery address' })
    await u.type(within(form).getByLabelText('Mobile number'), '9876543210')
    await u.type(within(form).getByLabelText('Address line 1'), '12 MG Road')
    await u.type(within(form).getByLabelText('City'), 'Jaipur')
    await u.selectOptions(within(form).getByLabelText('State'), 'Rajasthan')
    await u.type(within(form).getByLabelText('PIN code'), '302001')
    await u.click(within(form).getByRole('button', { name: 'Save address' }))
    expect(await within(form).findByText('PIN code is not serviceable')).toBeInTheDocument()
    expect(within(form).getByLabelText('PIN code')).toHaveAttribute('aria-invalid', 'true')
  })

  it('explains the address limit with the server message', async () => {
    serveCheckout({ addresses: [] })
    server.use(http.post(`${API}/me/addresses`, () => fail(422, 'ADDRESS_LIMIT_REACHED', 'You can save at most 20 addresses.')))
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Continue' }))
    const form = await screen.findByRole('form', { name: 'New delivery address' })
    await u.type(within(form).getByLabelText('Mobile number'), '9876543210')
    await u.type(within(form).getByLabelText('Address line 1'), '12 MG Road')
    await u.type(within(form).getByLabelText('City'), 'Jaipur')
    await u.selectOptions(within(form).getByLabelText('State'), 'Rajasthan')
    await u.type(within(form).getByLabelText('PIN code'), '302001')
    await u.click(within(form).getByRole('button', { name: 'Save address' }))
    expect(await screen.findByText('You can save at most 20 addresses.')).toBeInTheDocument()
  })
})

describe('payment methods', () => {
  const codTooBig: PaymentOption = {
    method: 'COD',
    label: 'Cash on Delivery',
    available: false,
    maxOrderAmount: 10000,
    reasonCode: 'COD_LIMIT_EXCEEDED',
    reasonMessage: 'Cash on delivery is available for orders up to ₹10,000.',
  }

  it('shows a clear message and blocks placing when COD is above its limit', async () => {
    serveCheckout({
      quote: quoteOf({
        total: 12000,
        canPlaceOrder: false,
        paymentOptions: [codTooBig],
        blockers: [{ code: 'COD_LIMIT_EXCEEDED', message: 'Cash on delivery is available for orders up to ₹10,000.' }],
      }),
    })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    const cod = await toPayment(u)
    expect(cod).toBeDisabled()
    expect(screen.getAllByText('Cash on delivery is available for orders up to ₹10,000.').length).toBeGreaterThan(0)
    expect(placeButton()).toBeDisabled()
    expect(screen.queryByRole('radio', { name: /online/i })).not.toBeInTheDocument()
  })

  it('shows COD as unavailable with the reason when it is switched off', async () => {
    serveCheckout({
      quote: quoteOf({
        canPlaceOrder: false,
        paymentOptions: [{ method: 'COD', label: 'Cash on Delivery', available: false, reasonCode: 'COD_DISABLED', reasonMessage: 'Cash on delivery is not offered right now.' }],
        blockers: [{ code: 'COD_DISABLED', message: 'Cash on delivery is not offered right now.' }],
      }),
    })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    expect(await toPayment(u)).toBeDisabled()
    expect(screen.getAllByText('Cash on delivery is not offered right now.').length).toBeGreaterThan(0)
    expect(placeButton()).toBeDisabled()
  })

  const online: PaymentOption = { method: 'ONLINE', label: 'Pay online', available: true }

  it('never shows online payment while the site config has it disabled, even if the quote lists it', async () => {
    serveCheckout({ quote: quoteOf({ paymentOptions: [{ method: 'COD', label: 'Cash on Delivery', available: true, fee: 49 }, online] }) })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await toPayment(u)
    expect(screen.queryByRole('radio', { name: /Pay online/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('radio', { name: /Cash on Delivery/ })).toHaveLength(1)
  })

  it('shows online payment only when the site config enables it and the quote lists it as available', async () => {
    const base = siteConfig()
    mockSiteConfig(siteConfig({ business: { ...base.business, payments: { onlineEnabled: true } } }))
    serveCheckout({ quote: quoteOf({ paymentOptions: [{ method: 'COD', label: 'Cash on Delivery', available: true, fee: 49 }, online] }) })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await toPayment(u)
    expect(await screen.findByRole('radio', { name: /Pay online/ })).toBeEnabled()
  })
})

describe('placing the order', () => {
  it('reuses the Idempotency-Key when the same attempt is retried after a network failure', async () => {
    const h = serveCheckout({
      orderResponder: (n) => (n === 1 ? HttpResponse.error() : ok(orderOf(), 201)),
    })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await toPayment(u)
    await u.click(placeButton())
    expect(await screen.findByText(/we cannot tell whether your order went through/i)).toBeInTheDocument()
    expect(h.orders).toHaveLength(1)
    await u.click(placeButton())
    expect(await screen.findByRole('heading', { name: 'Thank you for your order' })).toBeInTheDocument()
    expect(h.orders).toHaveLength(2)
    expect(h.orders[1].key).toBe(h.orders[0].key)
    expect(h.orders[0].key).toBeTruthy()
  })

  it('uses a new key after the server refused the first attempt, and shows its message', async () => {
    const h = serveCheckout({
      orderResponder: (n) => (n === 1 ? fail(422, 'COUPON_EXPIRED', 'This coupon has expired') : ok(orderOf(), 201)),
    })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await toPayment(u)
    await u.click(placeButton())
    expect(await screen.findByText('This coupon has expired. Review it in your bag.')).toBeInTheDocument()
    await u.click(placeButton())
    expect(await screen.findByRole('heading', { name: 'Thank you for your order' })).toBeInTheDocument()
    expect(h.orders).toHaveLength(2)
    expect(h.orders[1].key).not.toBe(h.orders[0].key)
  })

  it('uses a new key when the address changed between attempts, and reuses it after a 5xx', async () => {
    const h = serveCheckout({
      orderResponder: (n) => (n <= 2 ? fail(503, 'UNAVAILABLE', 'Service unavailable') : ok(orderOf(), 201)),
    })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await toPayment(u)
    await u.click(placeButton())
    expect(await screen.findByText(/Something went wrong on our side/)).toBeInTheDocument()
    await u.click(placeButton()) // 5xx again: same key
    await waitFor(() => expect(h.orders).toHaveLength(2))
    expect(h.orders[1].key).toBe(h.orders[0].key)
    await screen.findByText(/Something went wrong on our side/)
    // Pick the other address: a different order, so a different key.
    await u.click(screen.getByRole('button', { name: 'Change delivery address' }))
    await u.click(await screen.findByRole('radio', { name: /Meera Rao/ }))
    await u.click(screen.getByRole('button', { name: 'Deliver to this address' }))
    await u.click(await screen.findByRole('button', { name: 'Continue to payment' }))
    await screen.findByRole('radio', { name: /Cash on Delivery/ })
    await u.click(placeButton())
    expect(await screen.findByRole('heading', { name: 'Thank you for your order' })).toBeInTheDocument()
    expect(h.orders).toHaveLength(3)
    expect(h.orders[2].key).not.toBe(h.orders[0].key)
    expect((h.orders[2].body as { addressId: number }).addressId).toBe(2)
  })

  it('ignores a second placement while one is running (double click) and sends one request', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    const h = serveCheckout({
      orderResponder: async () => {
        await gate
        return ok(orderOf(), 201)
      },
    })
    const store = makeStore('CUSTOMER')
    store.dispatch(checkoutActions.addressSelected(1))
    const first = store.dispatch(placeOrder())
    const second = store.dispatch(placeOrder())
    expect(store.getState().checkout.placing).toBe(true)
    release()
    const [a, b] = await Promise.all([first, second])
    expect(placeOrder.fulfilled.match(a)).toBe(true)
    expect(placeOrder.rejected.match(b) && b.meta.condition).toBe(true)
    expect(h.orders).toHaveLength(1)
    expect(store.getState().checkout.lastOrder?.orderNumber).toBe('MD-20261120-48213')
    expect(store.getState().checkout.failure).toBeNull()
  })

  it('refreshes the bag and the quote when stock ran out, and explains it', async () => {
    const h = serveCheckout({ orderResponder: () => fail(422, 'OUT_OF_STOCK', 'Block Print Kurti 1 is out of stock') })
    renderApp('/checkout', 'CUSTOMER')
    const u = userEvent.setup()
    await toPayment(u)
    const cartReadsBefore = h.cartReads
    const quotesBefore = h.quoteBodies.length
    h.quote = quoteOf({
      canPlaceOrder: false,
      hasIssues: true,
      blockers: [{ code: 'OUT_OF_STOCK', message: 'Block Print Kurti 1 is out of stock' }],
    })
    await u.click(placeButton())
    expect(await screen.findByText(/has just sold out\. We have updated your bag/)).toBeInTheDocument()
    await waitFor(() => expect(h.cartReads).toBeGreaterThan(cartReadsBefore))
    await waitFor(() => expect(h.quoteBodies.length).toBeGreaterThan(quotesBefore))
    // The fresh quote lists the problem and the order cannot be placed until the bag is fixed.
    expect(await screen.findByText('Block Print Kurti 1 is out of stock', { selector: 'li' })).toBeInTheDocument()
    await waitFor(() => expect(placeButton()).toBeDisabled())
  })
})

describe('order confirmation page', () => {
  it('loads the order by number when opened directly (reload or shared link)', async () => {
    server.use(http.get(`${API}/orders/MD-20261120-48213`, () => ok(orderOf({ couponCode: 'WELCOME10', discount: 100, customerNote: 'Ring the bell' }))))
    renderApp('/checkout/confirmation/MD-20261120-48213', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'Thank you for your order' })).toBeInTheDocument()
    expect(screen.getByTestId('order-number')).toHaveTextContent('MD-20261120-48213')
    expect(screen.getByText(/A confirmation is on its way to asha@example.com/)).toBeInTheDocument()
    expect(screen.getByText('Ring the bell')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View my orders' })).toHaveAttribute('href', '/account/orders')
    const summary = screen.getByRole('region', { name: 'Order summary' })
    expect(within(summary).getByText(/Discount \(WELCOME10\)/)).toBeInTheDocument()
  })

  it('says so when the order does not exist (or belongs to somebody else)', async () => {
    server.use(http.get(`${API}/orders/MD-0`, () => fail(404, 'ORDER_NOT_FOUND', 'Order not found')))
    renderApp('/checkout/confirmation/MD-0', 'CUSTOMER')
    expect(await screen.findByText('We could not find that order')).toBeInTheDocument()
  })
})

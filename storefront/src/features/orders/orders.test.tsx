import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { ORDER_NUMBER, orderDetail, orderSummary, pageOf, trackingOf } from '../../test/accountFixtures'
import { API, fail, ok } from '../../test/fixtures'
import { server } from '../../test/server'
import { renderApp } from '../../test/utils'
import { formatDateTime, safeTrackingUrl } from './format'
import { canRequestReturn, canReview, orderStatusLabel, orderStatusTone, paymentLabel } from './status'
import type { OrderDetail, Tracking } from './types'

describe('order status helpers', () => {
  it('labels known statuses and humanises unknown ones', () => {
    expect(orderStatusLabel('OUT_FOR_DELIVERY')).toBe('Out for delivery')
    expect(orderStatusLabel('SOMETHING_NEW')).toBe('Something new')
    expect(orderStatusTone('DELIVERED')).toBe('success')
    expect(orderStatusTone('CANCELLED')).toBe('danger')
  })

  it('shows the order status instead of "pay on delivery" for a cancelled COD order', () => {
    expect(paymentLabel('COD_PENDING', 'CANCELLED')).toBe('No payment taken')
    expect(paymentLabel('COD_PENDING', 'PLACED')).toBe('Pay on delivery')
    expect(paymentLabel('COD_COLLECTED', 'DELIVERED')).toBe('Paid (cash on delivery)')
  })

  it('allows returns only after delivery and reviews only for delivered orders', () => {
    expect(canRequestReturn('DELIVERED')).toBe(true)
    expect(canRequestReturn('RETURN_REQUESTED')).toBe(true)
    expect(canRequestReturn('SHIPPED')).toBe(false)
    expect(canReview('DELIVERED')).toBe(true)
    expect(canReview('RETURN_REQUESTED')).toBe(false)
  })

  it('accepts http(s) tracking links only and formats dates in Indian time', () => {
    expect(safeTrackingUrl('https://track.example/1')).toBe('https://track.example/1')
    expect(safeTrackingUrl('http://track.example/1')).toBe('http://track.example/1')
    expect(safeTrackingUrl('javascript:alert(1)')).toBeNull()
    expect(safeTrackingUrl('')).toBeNull()
    expect(formatDateTime('2026-11-20T18:30:00.000Z')).toMatch(/21 Nov 2026/)
    expect(formatDateTime('not a date')).toBe('')
  })
})

describe('orders list', () => {
  it('lists the orders with status badges, previews and a link to each order', async () => {
    server.use(
      http.get(`${API}/orders`, () =>
        ok(
          pageOf([
            orderSummary(1, { status: 'SHIPPED', canCancel: false, itemCount: 4, preview: [{ productName: 'Jaipur Kurti 1', size: 'M', color: 'Red', quantity: 2 }] }),
            orderSummary(2, { status: 'CANCELLED', canCancel: false }),
          ]),
        ),
      ),
    )
    renderApp('/account/orders', 'CUSTOMER')
    const list = await screen.findByRole('list', { name: 'Your orders' })
    expect(within(list).getByText('MD-20261120-10001')).toBeInTheDocument()
    expect(within(list).getByText('Shipped')).toBeInTheDocument()
    expect(within(list).getByText('Cancelled')).toBeInTheDocument()
    expect(within(list).getByText('Jaipur Kurti 1')).toBeInTheDocument()
    expect(within(list).getByText('+ 2 more items')).toBeInTheDocument()
    expect(within(list).getAllByText('₹1,148.00').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'View details of order MD-20261120-10001' })).toHaveAttribute('href', '/account/orders/MD-20261120-10001')
  })

  it('reads and writes the page in the URL (1-based in the URL, 0-based to the API)', async () => {
    const requested: string[] = []
    server.use(
      http.get(`${API}/orders`, ({ request }) => {
        const url = new URL(request.url)
        requested.push(`${url.searchParams.get('page')}/${url.searchParams.get('size')}`)
        const p = Number(url.searchParams.get('page'))
        return ok(pageOf([orderSummary(p + 1)], { page: p, totalItems: 25, totalPages: 3 }))
      }),
    )
    const { router } = renderApp('/account/orders?page=2', 'CUSTOMER')
    expect(await screen.findByText('MD-20261120-10002')).toBeInTheDocument()
    expect(requested[0]).toBe('1/10')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Page 3' }))
    expect(await screen.findByText('MD-20261120-10003')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?page=3')
    expect(requested).toContain('2/10')
  })

  it('shows an empty state with a link to the shop', async () => {
    server.use(http.get(`${API}/orders`, () => ok(pageOf([]))))
    renderApp('/account/orders', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'No orders yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shop now' })).toHaveAttribute('href', '/shop')
  })

  it('shows an error banner and recovers with Try again', async () => {
    server.use(http.get(`${API}/orders`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp('/account/orders', 'CUSTOMER')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    server.use(http.get(`${API}/orders`, () => ok(pageOf([orderSummary(1)]))))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('MD-20261120-10001')).toBeInTheDocument()
  })
})

interface Served {
  order: OrderDetail
  tracking: Tracking
  orderReads: number
  cancelBodies: unknown[]
}

function serveOrder(order: OrderDetail = orderDetail(), tracking: Tracking = trackingOf()): Served {
  const s: Served = { order, tracking, orderReads: 0, cancelBodies: [] }
  server.use(
    http.get(`${API}/orders/${ORDER_NUMBER}`, () => {
      s.orderReads++
      return ok(s.order)
    }),
    http.get(`${API}/orders/${ORDER_NUMBER}/tracking`, () => ok(s.tracking)),
  )
  return s
}

describe('order details', () => {
  it('shows items, totals, address, payment and the status timeline with a courier link', async () => {
    serveOrder(
      orderDetail({
        status: 'SHIPPED',
        canCancel: false,
        couponCode: 'WELCOME10',
        discount: 100,
        shippedAt: '2026-11-21T08:00:00.000Z',
        shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', line2: 'Flat 4', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' },
        customerNote: 'Please call before delivery',
      }),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: `Order ${ORDER_NUMBER}` })).toBeInTheDocument()
    expect(screen.getAllByText('Shipped').length).toBeGreaterThan(0)

    expect(screen.getByRole('link', { name: 'Block Print Kurti 1' })).toHaveAttribute('href', '/product/block-print-kurti-1')
    expect(screen.getByText('Size M, Red')).toBeInTheDocument()

    const summary = screen.getByRole('complementary', { name: 'Order summary' })
    expect(within(summary).getByText('Discount (WELCOME10)')).toBeInTheDocument()
    expect(within(summary).getByText('₹2,146.00')).toBeInTheDocument()
    expect(within(summary).getByText('Asha Rao')).toBeInTheDocument()
    expect(within(summary).getByText(/Flat 4, Chennai, Tamil Nadu 600001/)).toBeInTheDocument()
    expect(within(summary).getByText('Cash on delivery')).toBeInTheDocument()
    expect(within(summary).getByText('Pay on delivery')).toBeInTheDocument()
    expect(within(summary).getByText('Please call before delivery')).toBeInTheDocument()

    const history = await screen.findByRole('list', { name: 'Order status history' })
    expect(within(history).getAllByRole('listitem')).toHaveLength(3)
    expect(within(history).getByText('Shipped via Delhivery (tracking DL998877)')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Track your package' })
    expect(link).toHaveAttribute('href', 'https://track.example/DL998877')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(screen.getByText(/DL998877/, { selector: 'span' })).toBeInTheDocument()
  })

  it('hides cancel and return actions when the order does not allow them', async () => {
    serveOrder(orderDetail({ status: 'SHIPPED', canCancel: false }))
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    await screen.findByRole('heading', { name: `Order ${ORDER_NUMBER}` })
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Return or exchange' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Write a review/ })).not.toBeInTheDocument()
  })

  it('offers return and review links for a delivered order', async () => {
    serveOrder(orderDetail({ status: 'DELIVERED', canCancel: false, deliveredAt: '2026-11-23T10:00:00.000Z' }), trackingOf({ status: 'DELIVERED' }))
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    expect(await screen.findByRole('link', { name: 'Return or exchange' })).toHaveAttribute('href', `/account/orders/${ORDER_NUMBER}/return`)
    expect(screen.getByRole('link', { name: 'Write a review for Block Print Kurti 1' })).toHaveAttribute('href', `/account/orders/${ORDER_NUMBER}/review/611`)
    expect(screen.getByText(/Returns are accepted within 7 days of delivery/)).toBeInTheDocument()
  })

  it('shows a not-found state for an unknown order, an error banner with retry otherwise', async () => {
    server.use(
      http.get(`${API}/orders/MD-NOPE`, () => fail(404, 'ORDER_NOT_FOUND', 'Order not found')),
      http.get(`${API}/orders/MD-NOPE/tracking`, () => fail(404, 'ORDER_NOT_FOUND', 'Order not found')),
    )
    renderApp('/account/orders/MD-NOPE', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'We could not find that order' })).toBeInTheDocument()
  })

  it('keeps the order visible when only the tracking request fails, and retries it', async () => {
    server.use(
      http.get(`${API}/orders/${ORDER_NUMBER}`, () => ok(orderDetail())),
      http.get(`${API}/orders/${ORDER_NUMBER}/tracking`, () => fail(500, 'INTERNAL_ERROR', 'Tracking is unavailable.')),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: `Order ${ORDER_NUMBER}` })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Tracking is unavailable.')
    server.use(http.get(`${API}/orders/${ORDER_NUMBER}/tracking`, () => ok(trackingOf())))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Order status history' })).toBeInTheDocument()
  })
})

describe('cancelling an order', () => {
  it('asks for confirmation, sends the reason, and shows the cancelled order', async () => {
    const s = serveOrder(orderDetail({ status: 'PLACED', canCancel: true }), trackingOf({ status: 'PLACED', shipment: undefined }))
    server.use(
      http.post(`${API}/orders/${ORDER_NUMBER}/cancel`, async ({ request }) => {
        s.cancelBodies.push(await request.json())
        s.order = orderDetail({ status: 'CANCELLED', canCancel: false, cancelReason: 'Ordered by mistake', cancelledAt: '2026-11-20T18:10:00.000Z' })
        s.tracking = trackingOf({
          status: 'CANCELLED',
          shipment: undefined,
          history: [
            { toStatus: 'PLACED', at: '2026-11-20T17:31:09.749Z' },
            { fromStatus: 'PLACED', toStatus: 'CANCELLED', note: 'Ordered by mistake', at: '2026-11-20T18:10:00.000Z' },
          ],
        })
        return ok(s.order)
      }),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this order?' })

    // "Keep my order" closes the dialog without calling the API.
    await u.click(within(dialog).getByRole('button', { name: 'Keep my order' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(s.cancelBodies).toHaveLength(0)

    await u.click(screen.getByRole('button', { name: 'Cancel order' }))
    const again = await screen.findByRole('dialog', { name: 'Cancel this order?' })
    await u.type(within(again).getByLabelText('Reason (optional)'), 'Ordered by mistake')
    await u.click(within(again).getByRole('button', { name: 'Yes, cancel order' }))

    expect(await screen.findByText('Your order has been cancelled.')).toBeInTheDocument()
    expect(s.cancelBodies).toEqual([{ reason: 'Ordered by mistake' }])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
    expect(screen.getByText('Reason: Ordered by mistake')).toBeInTheDocument()
    expect(screen.getByText('No payment taken')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Order status history' })).getAllByRole('listitem')).toHaveLength(2))
  })

  it('cancels without a reason by sending no body', async () => {
    serveOrder(orderDetail({ status: 'PLACED', canCancel: true }))
    let contentLength: string | null = 'unset'
    server.use(
      http.post(`${API}/orders/${ORDER_NUMBER}/cancel`, ({ request }) => {
        contentLength = request.headers.get('content-length')
        return ok(orderDetail({ status: 'CANCELLED', canCancel: false }))
      }),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, cancel order' }))
    expect(await screen.findByText('Your order has been cancelled.')).toBeInTheDocument()
    expect(contentLength === null || contentLength === '0').toBe(true)
  })

  it('reflects CANCELLATION_NOT_ALLOWED inside the dialog and re-reads the order', async () => {
    const s = serveOrder(orderDetail({ status: 'PROCESSING', canCancel: true }))
    server.use(
      http.post(`${API}/orders/${ORDER_NUMBER}/cancel`, () => {
        s.order = orderDetail({ status: 'SHIPPED', canCancel: false })
        return fail(422, 'CANCELLATION_NOT_ALLOWED', 'This order can no longer be cancelled.')
      }),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = await screen.findByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Yes, cancel order' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This order can no longer be cancelled.')
    // The page behind re-read the order: the cancel button is gone.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument())
    expect(s.orderReads).toBeGreaterThanOrEqual(2)
  })

  it('shows other server errors and lets the customer try again', async () => {
    serveOrder(orderDetail({ status: 'PLACED', canCancel: true }))
    server.use(http.post(`${API}/orders/${ORDER_NUMBER}/cancel`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = await screen.findByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Yes, cancel order' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    expect(within(dialog).getByRole('button', { name: 'Yes, cancel order' })).toBeEnabled()
  })

  it('refuses a reason above 500 characters before calling the API', async () => {
    serveOrder(orderDetail({ status: 'PLACED', canCancel: true }))
    let called = false
    server.use(http.post(`${API}/orders/${ORDER_NUMBER}/cancel`, () => ((called = true), ok(orderDetail()))))
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = await screen.findByRole('dialog')
    const box = within(dialog).getByLabelText('Reason (optional)')
    await u.click(box)
    await u.paste('x'.repeat(501))
    expect(within(dialog).getByText(/under 500 characters/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Yes, cancel order' })).toBeDisabled()
    expect(called).toBe(false)
  })

  it('closes the dialog with Escape', async () => {
    serveOrder(orderDetail({ status: 'PLACED', canCancel: true }))
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await u.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

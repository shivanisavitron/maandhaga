import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import { adminOrder, orderRow } from './testFixtures'

describe('Orders list', () => {
  it('lists orders with customer, total, payment and status', async () => {
    server.use(http.get(`${API}/admin/orders`, () => ok(page([orderRow(), orderRow({ id: 302, orderNumber: 'MD-20261120-11111', status: 'DELIVERED', paymentStatus: 'COD_COLLECTED', customerName: 'Ravi K' })]))))
    renderApp('/orders')
    const table = await screen.findByRole('table', { name: 'Orders' })
    expect(await within(table).findByRole('link', { name: 'MD-20261120-48213' })).toHaveAttribute('href', '/orders/301')
    expect(within(table).getByText('Ravi K')).toBeInTheDocument()
    expect(within(table).getByText('Placed', { selector: 'span' })).toBeInTheDocument()
    expect(within(table).getByText('Delivered', { selector: 'span' })).toBeInTheDocument()
    expect(within(table).getAllByText('Cash on delivery')).toHaveLength(2)
  })

  it('sends the search, status and date filters and resets to the first page', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/orders`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([orderRow()]))
      }),
    )
    renderApp('/orders')
    const u = userEvent.setup()
    await screen.findByText('MD-20261120-48213')
    expect(queries[0]).toBe('?page=0&size=20')

    await u.selectOptions(screen.getByLabelText('Status'), 'SHIPPED')
    await waitFor(() => expect(queries.at(-1)).toBe('?status=SHIPPED&page=0&size=20'))
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-20' } })
    await waitFor(() => expect(queries.at(-1)).toBe('?status=SHIPPED&from=2026-11-01&to=2026-11-20&page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search orders' }), 'asha')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=asha&status=SHIPPED&from=2026-11-01&to=2026-11-20&page=0&size=20'))

    await u.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(queries.at(-1)).toBe('?page=0&size=20'))
  })

  it('offers all 13 statuses and does not search an impossible date range', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/orders`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([orderRow()]))
      }),
    )
    renderApp('/orders')
    await screen.findByText('MD-20261120-48213')
    expect(within(screen.getByLabelText('Status')).getAllByRole('option')).toHaveLength(14)
    const before = queries.length
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-10' } })
    await waitFor(() => expect(queries.length).toBe(before + 1))
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-01' } })
    expect(await screen.findByText('The end date must not be before the start date.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 100))
    expect(queries.length).toBe(before + 1)
  })

  it('shows an error banner with retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/orders`, () => {
        calls++
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(page([orderRow()]))
      }),
    )
    renderApp('/orders')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('MD-20261120-48213')).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    server.use(http.get(`${API}/admin/orders`, () => ok(page([]))))
    renderApp('/orders')
    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
  })
})

describe('Order detail', () => {
  function serveOrder(initial = adminOrder()) {
    const state = { detail: initial, gets: 0 }
    server.use(
      http.get(`${API}/admin/orders/${initial.order.id}`, () => {
        state.gets++
        return ok(state.detail)
      }),
    )
    return state
  }

  it('shows items, totals, customer, address, payment and the status history', async () => {
    serveOrder(
      adminOrder({
        history: [
          { id: 1, toStatus: 'PLACED', note: 'Order placed (Cash on Delivery)', actorName: 'Asha Rao', at: '2026-11-20T17:31:09.749Z' },
          { id: 2, fromStatus: 'PLACED', toStatus: 'CONFIRMED', note: 'Cash on delivery order confirmed', actorName: 'Store Admin', at: '2026-11-20T18:00:00.000Z' },
        ],
      }),
    )
    renderApp('/orders/301')
    expect(await screen.findByRole('heading', { name: 'Order MD-20261120-48213' })).toBeInTheDocument()
    expect(screen.getByText('Jaipur Block Print Cotton Kurti')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Jaipur Block Print Cotton Kurti' })).toHaveAttribute('src', '/placeholders/product-1.svg')
    expect(screen.getByText('Discount (WELCOME10)')).toBeInTheDocument()
    expect(screen.getAllByText('₹1,048')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/customers/7')
    expect(screen.getByText('12 MG Road')).toBeInTheDocument()
    expect(screen.getByText('Please call before delivery')).toBeInTheDocument()
    expect(screen.getByText('Cash on delivery order confirmed')).toBeInTheDocument()
    expect(screen.getByText(/Store Admin/)).toBeInTheDocument()
    expect(screen.getByText('Not shipped yet.')).toBeInTheDocument()
  })

  it('shows a loading skeleton and then an error banner that can retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/orders/301`, () => {
        calls++
        return calls === 1 ? fail(404, 'ORDER_NOT_FOUND', 'Order not found.') : ok(adminOrder())
      }),
    )
    renderApp('/orders/301')
    expect(await screen.findByRole('alert')).toHaveTextContent('Order not found.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Jaipur Block Print Cotton Kurti')).toBeInTheDocument()
  })

  it('shows only the legal next statuses in the status control', async () => {
    serveOrder(adminOrder({ order: { status: 'SHIPPED' }, allowedNextStatuses: ['OUT_FOR_DELIVERY', 'DELIVERED'] }))
    renderApp('/orders/301')
    const select = await screen.findByLabelText('Next status')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose a status…', 'Out for delivery', 'Delivered'])
    expect(screen.queryByRole('button', { name: 'Add shipment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm COD order' })).not.toBeInTheDocument()
  })

  it('updates the status with a note and shows the new state without refetching', async () => {
    const state = serveOrder(adminOrder({ order: { status: 'CONFIRMED' }, allowedNextStatuses: ['PROCESSING', 'CANCELLED'] }))
    const bodies: unknown[] = []
    server.use(
      http.patch(`${API}/admin/orders/301/status`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(adminOrder({ order: { status: 'PROCESSING' }, allowedNextStatuses: ['SHIPPED', 'CANCELLED'] }))
      }),
    )
    renderApp('/orders/301')
    const u = userEvent.setup()
    await u.selectOptions(await screen.findByLabelText('Next status'), 'PROCESSING')
    await u.type(screen.getByLabelText(/Note for the customer/), 'Packing now')
    await u.click(screen.getByRole('button', { name: 'Update status' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'PROCESSING', note: 'Packing now' }]))
    expect(await screen.findByText('Order marked processing.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Add shipment' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Next status')).not.toBeInTheDocument()
    expect(state.gets).toBe(1)
  })

  it('asks to choose a status before updating', async () => {
    serveOrder(adminOrder({ order: { status: 'CONFIRMED' }, allowedNextStatuses: ['PROCESSING'] }))
    renderApp('/orders/301')
    await userEvent.click(await screen.findByRole('button', { name: 'Update status' }))
    expect(await screen.findByText('Choose the next status first.')).toBeInTheDocument()
  })

  it('confirms a COD order through a confirmation dialog', async () => {
    let calls = 0
    serveOrder()
    server.use(
      http.post(`${API}/admin/orders/301/confirm-cod`, () => {
        calls++
        return ok(adminOrder({ order: { status: 'CONFIRMED', confirmedAt: '2026-11-20T18:00:00Z' }, allowedNextStatuses: ['PROCESSING', 'CANCELLED'] }))
      }),
    )
    renderApp('/orders/301')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Confirm COD order' }))
    const dialog = screen.getByRole('dialog', { name: 'Confirm cash on delivery order' })
    await u.click(within(dialog).getByRole('button', { name: 'Confirm order' }))
    await waitFor(() => expect(calls).toBe(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Order confirmed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm COD order' })).not.toBeInTheDocument()
    expect(within(await screen.findByLabelText('Next status')).getByRole('option', { name: 'Processing' })).toBeInTheDocument()
  })

  it('adds a shipment: validates the courier and the link, then sends the courier and tracking details', async () => {
    serveOrder(adminOrder({ order: { status: 'PROCESSING' }, allowedNextStatuses: ['SHIPPED', 'CANCELLED'] }))
    const bodies: unknown[] = []
    server.use(
      http.post(`${API}/admin/orders/301/shipment`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(
          adminOrder({
            order: { status: 'SHIPPED' },
            shipments: [{ id: 9, courier: 'Delhivery', trackingNumber: 'DL998877', trackingUrl: 'https://track.example/DL998877', status: 'SHIPPED', shippedAt: '2026-11-21T08:00:00Z' }],
            allowedNextStatuses: ['OUT_FOR_DELIVERY', 'DELIVERED'],
          }),
        )
      }),
    )
    renderApp('/orders/301')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add shipment' }))
    const dialog = screen.getByRole('dialog', { name: 'Add shipment' })
    await u.click(within(dialog).getByRole('button', { name: 'Save shipment' }))
    expect(await within(dialog).findByText('Enter the courier name.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await u.type(within(dialog).getByLabelText(/^Courier/), 'Delhivery')
    await u.type(within(dialog).getByLabelText('Tracking number'), 'DL998877')
    await u.type(within(dialog).getByLabelText('Tracking link'), 'ftp://bad.example')
    await u.click(within(dialog).getByRole('button', { name: 'Save shipment' }))
    expect(await within(dialog).findByText(/starting with http/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await u.clear(within(dialog).getByLabelText('Tracking link'))
    await u.type(within(dialog).getByLabelText('Tracking link'), 'https://track.example/DL998877')
    await u.click(within(dialog).getByRole('button', { name: 'Save shipment' }))
    await waitFor(() => expect(bodies).toEqual([{ courier: 'Delhivery', trackingNumber: 'DL998877', trackingUrl: 'https://track.example/DL998877' }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('link', { name: 'Track shipment' })).toHaveAttribute('href', 'https://track.example/DL998877')
    expect(screen.queryByRole('button', { name: 'Add shipment' })).not.toBeInTheDocument()
  })

  it('cancels with a required reason', async () => {
    serveOrder()
    const bodies: unknown[] = []
    server.use(
      http.post(`${API}/admin/orders/301/cancel`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(adminOrder({ order: { status: 'CANCELLED', cancelReason: 'Out of fabric', cancelledAt: '2026-11-20T19:00:00Z' }, allowedNextStatuses: [] }))
      }),
    )
    renderApp('/orders/301')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel order' })
    await u.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
    expect(await within(dialog).findByText(/A reason is required/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
    await u.type(within(dialog).getByLabelText(/^Reason/), 'Out of fabric')
    await u.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
    await waitFor(() => expect(bodies).toEqual([{ reason: 'Out of fabric' }]))
    expect(await screen.findByText(/Cancelled on .*: Out of fabric/)).toBeInTheDocument()
    expect(screen.getByText(/No further changes are available/)).toBeInTheDocument()
  })

  it('explains an optimistic-lock conflict and reloads the order', async () => {
    const state = serveOrder(adminOrder({ order: { status: 'CONFIRMED' }, allowedNextStatuses: ['PROCESSING', 'CANCELLED'] }))
    server.use(http.patch(`${API}/admin/orders/301/status`, () => fail(409, 'CONCURRENT_UPDATE', 'The order was modified by another request.')))
    renderApp('/orders/301')
    const u = userEvent.setup()
    await u.selectOptions(await screen.findByLabelText('Next status'), 'PROCESSING')
    await u.click(screen.getByRole('button', { name: 'Update status' }))
    expect(await screen.findByText(/Someone else changed this order at the same moment/)).toBeInTheDocument()
    await waitFor(() => expect(state.gets).toBe(2))
  })

  it('shows an illegal transition message in the dialog and reloads', async () => {
    const state = serveOrder(adminOrder({ order: { status: 'PROCESSING' }, allowedNextStatuses: ['SHIPPED', 'CANCELLED'] }))
    server.use(http.post(`${API}/admin/orders/301/cancel`, () => fail(422, 'INVALID_STATUS_TRANSITION', 'Order cannot move from SHIPPED to CANCELLED.')))
    renderApp('/orders/301')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Cancel order' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel order' })
    await u.type(within(dialog).getByLabelText(/^Reason/), 'Changed my mind')
    await u.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
    expect(await within(dialog).findByText(/Order cannot move from SHIPPED to CANCELLED\. The order has been reloaded/)).toBeInTheDocument()
    await waitFor(() => expect(state.gets).toBe(2))
  })
})

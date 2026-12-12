import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp, renderWithProviders } from '../../test/utils'
import { refund } from '../refunds/testFixtures'
import { OrderReturnsPanel } from './components/OrderReturnsPanel'
import { adminReturn } from './testFixtures'

describe('Returns list', () => {
  it('lists requests with item, order, customer, reason and status', async () => {
    server.use(
      http.get(`${API}/admin/returns`, () =>
        ok(page([adminReturn(), adminReturn({ id: 15, orderId: 302, orderNumber: 'MD-20261120-11111', type: 'EXCHANGE', status: 'PICKED_UP', customerName: 'Ravi K', reasonLabel: 'Quality issue' })])),
      ),
    )
    renderApp('/returns')
    const table = await screen.findByRole('table', { name: 'Return requests' })
    expect(await within(table).findByRole('link', { name: '#14' })).toHaveAttribute('href', '/returns/14')
    expect(within(table).getAllByText('Jaipur Block Print Cotton Kurti')).toHaveLength(2)
    expect(within(table).getByRole('link', { name: 'MD-20261120-48213' })).toHaveAttribute('href', '/orders/301')
    expect(within(table).getByText('Ravi K')).toBeInTheDocument()
    expect(within(table).getByText('Quality issue')).toBeInTheDocument()
    expect(within(table).getByText('Exchange')).toBeInTheDocument()
    expect(within(table).getByText('Requested', { selector: 'span' })).toBeInTheDocument()
    expect(within(table).getByText('Picked up', { selector: 'span' })).toBeInTheDocument()
  })

  it('sends the search and status filters (also from the URL) and resets to the first page', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/returns`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([adminReturn()]))
      }),
    )
    renderApp('/returns?q=MD-2026&status=APPROVED')
    const u = userEvent.setup()
    await screen.findByText('Jaipur Block Print Cotton Kurti')
    expect(queries[0]).toBe('?q=MD-2026&status=APPROVED&page=0&size=20')
    expect(screen.getByLabelText('Status')).toHaveValue('APPROVED')
    expect(within(screen.getByLabelText('Status')).getAllByRole('option')).toHaveLength(7)

    await u.selectOptions(screen.getByLabelText('Status'), 'RECEIVED')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=MD-2026&status=RECEIVED&page=0&size=20'))
    await u.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(queries.at(-1)).toBe('?page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search returns' }), 'asha')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=asha&page=0&size=20'))
  })

  it('shows an error banner with retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/returns`, () => {
        calls++
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(page([adminReturn()]))
      }),
    )
    renderApp('/returns')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Jaipur Block Print Cotton Kurti')).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    server.use(http.get(`${API}/admin/returns`, () => ok(page([]))))
    renderApp('/returns')
    expect(await screen.findByText('No return requests yet')).toBeInTheDocument()
  })
})

describe('Return detail', () => {
  function serveReturn(initial = adminReturn()) {
    const state = { gets: 0 }
    server.use(
      http.get(`${API}/admin/returns/${initial.id}`, () => {
        state.gets++
        return ok(initial)
      }),
    )
    return state
  }

  function servePatch(next: ReturnType<typeof adminReturn>) {
    const bodies: unknown[] = []
    server.use(
      http.patch(`${API}/admin/returns/${next.id}`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(next)
      }),
    )
    return bodies
  }

  it('shows the item, reason, comments, customer, order and a link to each', async () => {
    serveReturn()
    renderApp('/returns/14')
    expect(await screen.findByRole('heading', { name: 'Return request #14' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Jaipur Block Print Cotton Kurti' })).toHaveAttribute('src', '/placeholders/product-1.svg')
    expect(screen.getByText('Size or fit is not right')).toBeInTheDocument()
    expect(screen.getByText('Runs small')).toBeInTheDocument()
    expect(screen.getByText('1 of 3 units · ₹1,000 each')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/customers/7')
    expect(screen.getByRole('link', { name: 'MD-20261120-48213' })).toHaveAttribute('href', '/orders/301')
    expect(screen.getByText('No refund has been opened for this request.')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Return progress' })).toBeInTheDocument()
  })

  it('shows a loading error with retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/returns/14`, () => {
        calls++
        return calls === 1 ? fail(404, 'RETURN_NOT_FOUND', 'Return request not found.') : ok(adminReturn())
      }),
    )
    renderApp('/returns/14')
    expect(await screen.findByRole('alert')).toHaveTextContent('Return request not found.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Runs small')).toBeInTheDocument()
  })

  it('offers only the actions the server allows', async () => {
    serveReturn(adminReturn({ status: 'PICKED_UP', allowedActions: ['MARK_RECEIVED'] }))
    renderApp('/returns/14')
    expect(await screen.findByRole('button', { name: 'Mark received' })).toBeInTheDocument()
    for (const name of ['Approve', 'Reject', 'Mark picked up', 'Close request', 'Create refund']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('does not look up refund balances until the refund dialog is opened', async () => {
    serveReturn(adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'] }))
    const refundCalls: string[] = []
    server.use(
      http.get(`${API}/admin/refunds`, ({ request }) => {
        refundCalls.push(request.url)
        return ok(page([]))
      }),
    )
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Create refund' }))
    await screen.findByRole('dialog', { name: 'Create refund' })
    await waitFor(() => expect(refundCalls).toHaveLength(1))
    expect(refundCalls[0]).toContain('q=MD-20261120-48213')
  })

  it('makes no refund request when the page only shows a pending request', async () => {
    serveReturn()
    const refundCalls: string[] = []
    server.use(
      http.get(`${API}/admin/refunds`, ({ request }) => {
        refundCalls.push(request.url)
        return ok(page([]))
      }),
    )
    renderApp('/returns/14')
    await screen.findByText('Runs small')
    await new Promise((r) => setTimeout(r, 100))
    expect(refundCalls).toHaveLength(0)
  })

  it('has no actions for a rejected request and shows the note', async () => {
    serveReturn(adminReturn({ status: 'REJECTED', allowedActions: [], adminNote: 'Tags were removed' }))
    renderApp('/returns/14')
    expect(await screen.findByText(/This request was rejected/)).toBeInTheDocument()
    expect(screen.getByText('Tags were removed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('approves a request and then shows the next legal actions', async () => {
    serveReturn()
    const bodies = servePatch(adminReturn({ status: 'APPROVED', allowedActions: ['REJECT', 'MARK_PICKED_UP', 'MARK_RECEIVED'] }))
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Approve' }))
    const dialog = screen.getByRole('dialog', { name: 'Approve request' })
    await u.type(within(dialog).getByLabelText(/Note for the customer/), 'Please keep the tags on')
    await u.click(within(dialog).getByRole('button', { name: 'Approve request' }))
    await waitFor(() => expect(bodies).toEqual([{ action: 'APPROVE', note: 'Please keep the tags on' }]))
    expect(await screen.findByText('Request approved.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Mark picked up' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('does not reject without a note, then sends it', async () => {
    serveReturn()
    const bodies = servePatch(adminReturn({ status: 'REJECTED', allowedActions: [], adminNote: 'Tags were removed' }))
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = screen.getByRole('dialog', { name: 'Reject request' })
    await u.click(within(dialog).getByRole('button', { name: 'Reject request' }))
    expect(await within(dialog).findByText(/A note is required to reject/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
    await u.type(within(dialog).getByLabelText(/Note for the customer/), 'Tags were removed')
    await u.click(within(dialog).getByRole('button', { name: 'Reject request' }))
    await waitFor(() => expect(bodies).toEqual([{ action: 'REJECT', note: 'Tags were removed' }]))
    expect(await screen.findByText(/This request was rejected/)).toBeInTheDocument()
  })

  it('marks received with restock on, shows the restocked units and offers the refund', async () => {
    serveReturn(adminReturn({ status: 'APPROVED', allowedActions: ['REJECT', 'MARK_PICKED_UP', 'MARK_RECEIVED'] }))
    const bodies = servePatch(adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'], restockedQuantity: 1, orderStatus: 'RETURNED' }))
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Mark received' }))
    const dialog = screen.getByRole('dialog', { name: 'Mark as received' })
    expect(within(dialog).getByLabelText(/Put the returned units back in stock/)).not.toBeChecked()
    await u.click(within(dialog).getByLabelText(/Put the returned units back in stock/))
    await u.click(within(dialog).getByRole('button', { name: 'Mark received' }))
    await waitFor(() => expect(bodies).toEqual([{ action: 'MARK_RECEIVED', restock: true }]))
    expect(await screen.findByText('Put back in stock')).toBeInTheDocument()
    expect(screen.getByText('1 unit')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Create refund' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close request' })).toBeInTheDocument()
  })

  it('does not restock unless asked to', async () => {
    serveReturn(adminReturn({ status: 'PICKED_UP', allowedActions: ['MARK_RECEIVED'] }))
    const bodies = servePatch(adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'], restockedQuantity: 0 }))
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Mark received' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark received' }))
    await waitFor(() => expect(bodies).toEqual([{ action: 'MARK_RECEIVED', restock: false }]))
    expect(await screen.findByText('0 units')).toBeInTheDocument()
  })

  it('explains an optimistic-lock conflict and reloads the request', async () => {
    const state = serveReturn()
    server.use(http.patch(`${API}/admin/returns/14`, () => fail(409, 'CONCURRENT_UPDATE', 'The order was modified by another request.')))
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Approve' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve request' }))
    expect(await screen.findByText(/Someone else changed this order at the same moment/)).toBeInTheDocument()
    await waitFor(() => expect(state.gets).toBe(2))
  })

  it('shows an illegal transition in the dialog and reloads', async () => {
    const state = serveReturn()
    server.use(http.patch(`${API}/admin/returns/14`, () => fail(422, 'INVALID_RETURN_TRANSITION', 'Cannot approve a closed request.')))
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Approve' }))
    const dialog = screen.getByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Approve request' }))
    expect(await within(dialog).findByText(/Cannot approve a closed request\. The request has been reloaded/)).toBeInTheDocument()
    await waitFor(() => expect(state.gets).toBe(2))
  })

  it('never offers a refund for an exchange and says why', async () => {
    serveReturn(adminReturn({ type: 'EXCHANGE', status: 'RECEIVED', allowedActions: ['CLOSE'] }))
    renderApp('/returns/14')
    expect(await screen.findByText(/Exchanges are not refunded/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create refund' })).not.toBeInTheDocument()
  })

  it('does not offer a second refund while one is open, and links to it', async () => {
    serveReturn(adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'], refunds: [{ id: 5, amount: 1000, status: 'APPROVED' }] }))
    renderApp('/returns/14')
    expect(await screen.findByRole('link', { name: 'Refund #5' })).toHaveAttribute('href', '/refunds/5')
    expect(screen.queryByRole('button', { name: 'Create refund' })).not.toBeInTheDocument()
    expect(screen.getByText(/already has a refund/)).toBeInTheDocument()
  })

  it('creates a refund from the return, checks the amount against the balance and opens the refund', async () => {
    serveReturn(adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'], restockedQuantity: 1 }))
    const bodies: unknown[] = []
    server.use(
      http.get(`${API}/admin/refunds`, () => ok(page([refund({ id: 4, status: 'REFUNDED', returnId: 99, allowedStatuses: [], refundableRemaining: 400 })]))),
      http.post(`${API}/admin/refunds`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(refund(), 201)
      }),
      http.get(`${API}/admin/refunds/5`, () => ok(refund())),
    )
    renderApp('/returns/14')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Create refund' }))
    const dialog = screen.getByRole('dialog', { name: 'Create refund' })
    expect(within(dialog).getByText(/Cash on delivery refund/)).toBeInTheDocument()
    expect(await within(dialog).findByText(/Still refundable on this payment: ₹400/)).toBeInTheDocument()
    await u.type(within(dialog).getByLabelText(/^Amount/), '500')
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    expect(await within(dialog).findByText(/cannot be more than the refundable balance of ₹400/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await u.clear(within(dialog).getByLabelText(/^Amount/))
    await u.type(within(dialog).getByLabelText(/^Amount/), '350.50')
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    await waitFor(() => expect(bodies).toEqual([{ returnId: 14, amount: 350.5 }]))
    expect(await screen.findByRole('heading', { name: 'Refund #5' })).toBeInTheDocument()
  })
})

describe('OrderReturnsPanel', () => {
  it('lists only the requests of that exact order and links to them and to the order refunds', async () => {
    let query = ''
    server.use(
      http.get(`${API}/admin/returns`, ({ request }) => {
        query = new URL(request.url).search
        return ok(page([adminReturn(), adminReturn({ id: 16, orderId: 3010, orderNumber: 'MD-20261120-48213-X', productName: 'Other order item' })]))
      }),
    )
    renderWithProviders(<OrderReturnsPanel orderId={301} orderNumber="MD-20261120-48213" />)
    expect(await screen.findByRole('link', { name: 'Return #14' })).toHaveAttribute('href', '/returns/14')
    expect(screen.queryByText('Other order item')).not.toBeInTheDocument()
    expect(query).toBe('?q=MD-20261120-48213&page=0&size=100')
    expect(screen.getByRole('link', { name: 'View refunds of this order' })).toHaveAttribute('href', '/refunds?q=MD-20261120-48213')
  })

  it('says so when the order has no requests', async () => {
    server.use(http.get(`${API}/admin/returns`, () => ok(page([]))))
    renderWithProviders(<OrderReturnsPanel orderId={301} orderNumber="MD-20261120-48213" />)
    expect(await screen.findByText('No return or exchange requests for this order.')).toBeInTheDocument()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import { orderRow } from '../orders/testFixtures'
import { adminReturn } from '../returns/testFixtures'
import { refund } from './testFixtures'

describe('Refunds list', () => {
  it('lists refunds with order, return, amount, payout kind and status', async () => {
    server.use(
      http.get(`${API}/admin/refunds`, () =>
        ok(page([refund(), refund({ id: 6, returnId: undefined, orderNumber: 'MD-20261120-11111', orderId: 302, offline: false, paymentProvider: 'RAZORPAY', status: 'PROCESSING', amount: 500 })])),
      ),
    )
    renderApp('/refunds')
    const table = await screen.findByRole('table', { name: 'Refunds' })
    expect(await within(table).findByRole('link', { name: '#5' })).toHaveAttribute('href', '/refunds/5')
    expect(within(table).getByRole('link', { name: 'Return #14' })).toHaveAttribute('href', '/returns/14')
    expect(within(table).getByRole('link', { name: 'MD-20261120-11111' })).toHaveAttribute('href', '/orders/302')
    expect(within(table).getByText('Cancelled order')).toBeInTheDocument()
    expect(within(table).getByText('₹1,000')).toBeInTheDocument()
    expect(within(table).getByText('Cash on delivery (manual payout)')).toBeInTheDocument()
    expect(within(table).getByText('Prepaid (online)')).toBeInTheDocument()
    expect(within(table).getByText('Processing', { selector: 'span' })).toBeInTheDocument()
  })

  it('sends the filters, including a returnId deep link, and can remove them', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/refunds`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([refund()]))
      }),
    )
    renderApp('/refunds?returnId=14&status=REQUESTED')
    const u = userEvent.setup()
    await screen.findByRole('link', { name: '#5' })
    expect(queries[0]).toBe('?status=REQUESTED&returnId=14&page=0&size=20')
    expect(within(screen.getByLabelText('Status')).getAllByRole('option')).toHaveLength(6)

    await u.click(screen.getByRole('button', { name: 'Remove the return filter' }))
    await waitFor(() => expect(queries.at(-1)).toBe('?status=REQUESTED&page=0&size=20'))
    await u.selectOptions(screen.getByLabelText('Status'), 'FAILED')
    await waitFor(() => expect(queries.at(-1)).toBe('?status=FAILED&page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search refunds' }), 'asha')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=asha&status=FAILED&page=0&size=20'))
  })

  it('shows an error banner with retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/refunds`, () => {
        calls++
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(page([refund()]))
      }),
    )
    renderApp('/refunds')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: '#5' })).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    server.use(http.get(`${API}/admin/refunds`, () => ok(page([]))))
    renderApp('/refunds')
    expect(await screen.findByText('No refunds yet')).toBeInTheDocument()
  })
})

describe('Refund detail', () => {
  function serveRefund(initial = refund()) {
    const state = { gets: 0 }
    server.use(
      http.get(`${API}/admin/refunds/${initial.id}`, () => {
        state.gets++
        return ok(initial)
      }),
    )
    return state
  }

  function servePatch(next: ReturnType<typeof refund>) {
    const bodies: unknown[] = []
    server.use(
      http.patch(`${API}/admin/refunds/${next.id}`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(next)
      }),
    )
    return bodies
  }

  it('shows the amount, links, payment and the cash on delivery explanation', async () => {
    serveRefund()
    renderApp('/refunds/5')
    expect(await screen.findByRole('heading', { name: 'Refund #5' })).toBeInTheDocument()
    expect(screen.getAllByText('₹1,000').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'MD-20261120-48213' })).toHaveAttribute('href', '/orders/301')
    expect(screen.getByRole('link', { name: 'Return request #14' })).toHaveAttribute('href', '/returns/14')
    expect(screen.getByText('Still refundable')).toBeInTheDocument()
    expect(screen.getByText(/no money moves through this system/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Refund progress' })).toBeInTheDocument()
  })

  it('offers only the allowed statuses, and nothing once the refund is complete', async () => {
    serveRefund(refund({ status: 'PROCESSING', allowedStatuses: ['REFUNDED', 'FAILED'] }))
    renderApp('/refunds/5')
    expect(await screen.findByRole('button', { name: 'Mark refunded' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark failed' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark processing' })).not.toBeInTheDocument()
  })

  it('shows a finished refund without buttons', async () => {
    serveRefund(refund({ status: 'REFUNDED', allowedStatuses: [], processedAt: '2026-11-28T10:00:00.000Z' }))
    renderApp('/refunds/5')
    expect(await screen.findByText('This refund is complete.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark failed' })).not.toBeInTheDocument()
  })

  it('approves a refund and shows the next steps', async () => {
    serveRefund()
    const bodies = servePatch(refund({ status: 'APPROVED', allowedStatuses: ['PROCESSING', 'FAILED'] }))
    renderApp('/refunds/5')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Approve' }))
    await u.click(within(screen.getByRole('dialog', { name: 'Approve refund' })).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'APPROVED' }]))
    expect(await screen.findByText('Refund approved.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Mark processing' })).toBeInTheDocument()
  })

  it('requires a note to mark a refund as failed, then sends it', async () => {
    serveRefund()
    const bodies = servePatch(refund({ status: 'FAILED', allowedStatuses: [], reason: 'Return #14 | Bank rejected' }))
    renderApp('/refunds/5')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Mark failed' }))
    const dialog = screen.getByRole('dialog', { name: 'Mark refund as failed' })
    await u.click(within(dialog).getByRole('button', { name: 'Mark failed' }))
    expect(await within(dialog).findByText(/A note is required to mark a refund as failed/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
    await u.type(within(dialog).getByLabelText(/^Note/), 'Bank rejected')
    await u.click(within(dialog).getByRole('button', { name: 'Mark failed' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'FAILED', note: 'Bank rejected' }]))
    expect(await screen.findByText('This refund failed. Open a new refund from the return or order if the customer is still owed money.')).toBeInTheDocument()
  })

  it('hides the provider refund id for cash on delivery and explains the manual payout', async () => {
    serveRefund(refund({ status: 'PROCESSING', allowedStatuses: ['REFUNDED', 'FAILED'] }))
    const bodies = servePatch(refund({ status: 'REFUNDED', allowedStatuses: [] }))
    renderApp('/refunds/5')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Mark refunded' }))
    const dialog = screen.getByRole('dialog', { name: 'Mark refund as refunded' })
    expect(within(dialog).queryByLabelText(/Provider refund id/)).not.toBeInTheDocument()
    expect(within(dialog).getByText(/Pay the customer back yourself/)).toBeInTheDocument()
    await u.click(within(dialog).getByRole('button', { name: 'Mark refunded' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'REFUNDED' }]))
  })

  it('records the provider refund id of an online refund and shows a taken id inline', async () => {
    const online = refund({ offline: false, paymentProvider: 'RAZORPAY', status: 'PROCESSING', allowedStatuses: ['REFUNDED', 'FAILED'] })
    serveRefund(online)
    const bodies: unknown[] = []
    let calls = 0
    server.use(
      http.patch(`${API}/admin/refunds/5`, async ({ request }) => {
        bodies.push(await request.json())
        calls++
        return calls === 1 ? fail(409, 'PROVIDER_REFUND_ID_TAKEN', 'That id exists.') : ok(refund({ ...online, status: 'REFUNDED', allowedStatuses: [], providerRefundId: 'rfnd_2' }))
      }),
    )
    renderApp('/refunds/5')
    const u = userEvent.setup()
    expect(await screen.findByText(/No payment gateway is connected yet/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Mark refunded' }))
    const dialog = screen.getByRole('dialog', { name: 'Mark refund as refunded' })
    await u.type(within(dialog).getByLabelText(/Provider refund id/), 'rfnd_1')
    await u.click(within(dialog).getByRole('button', { name: 'Mark refunded' }))
    expect(await within(dialog).findByText(/already recorded on another refund/)).toBeInTheDocument()
    await u.clear(within(dialog).getByLabelText(/Provider refund id/))
    await u.type(within(dialog).getByLabelText(/Provider refund id/), 'rfnd_2')
    await u.click(within(dialog).getByRole('button', { name: 'Mark refunded' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'REFUNDED', providerRefundId: 'rfnd_1' }, { status: 'REFUNDED', providerRefundId: 'rfnd_2' }]))
    expect(await screen.findByText('rfnd_2')).toBeInTheDocument()
  })

  it('explains an optimistic-lock conflict and reloads the refund', async () => {
    const state = serveRefund()
    server.use(http.patch(`${API}/admin/refunds/5`, () => fail(409, 'CONCURRENT_UPDATE', 'The order was modified.')))
    renderApp('/refunds/5')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Approve' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }))
    expect(await screen.findByText(/Someone else changed this order at the same moment/)).toBeInTheDocument()
    await waitFor(() => expect(state.gets).toBe(2))
  })

  it('shows a loading error with retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/refunds/5`, () => {
        calls++
        return calls === 1 ? fail(404, 'REFUND_NOT_FOUND', 'Refund not found.') : ok(refund())
      }),
    )
    renderApp('/refunds/5')
    expect(await screen.findByRole('alert')).toHaveTextContent('Refund not found.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Refund #5' })).toBeInTheDocument()
  })
})

describe('Create refund', () => {
  function serveCandidates(returns = [adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'] })]) {
    server.use(
      http.get(`${API}/admin/refunds`, ({ request }) => {
        const q = new URL(request.url).searchParams.get('q')
        // The balance lookup of an order (q = order number) vs the list page.
        return ok(page(q ? [refund({ id: 4, status: 'REFUNDED', returnId: 99, allowedStatuses: [], refundableRemaining: 148 })] : [refund({ id: 8 })]))
      }),
      http.get(`${API}/admin/returns`, ({ request }) => {
        const status = new URL(request.url).searchParams.get('status')
        return ok(page(status === 'RECEIVED' ? returns : []))
      }),
      http.get(`${API}/admin/refunds/5`, () => ok(refund())),
    )
  }

  it('picks a received return, validates the amount against the refundable balance and creates the refund', async () => {
    serveCandidates([
      adminReturn({ status: 'RECEIVED', allowedActions: ['CLOSE'] }),
      adminReturn({ id: 20, status: 'RECEIVED', allowedActions: ['CLOSE'], refunds: [{ id: 1, amount: 10, status: 'REQUESTED' }], productName: 'Already refunded item' }),
      adminReturn({ id: 21, status: 'RECEIVED', type: 'EXCHANGE', allowedActions: ['CLOSE'], productName: 'Exchange item' }),
    ])
    const bodies: unknown[] = []
    server.use(
      http.post(`${API}/admin/refunds`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(refund(), 201)
      }),
    )
    renderApp('/refunds')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Create refund' }))
    const dialog = screen.getByRole('dialog', { name: 'Create refund' })

    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    expect(await within(dialog).findByText('Choose the return to refund.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    const radio = await within(dialog).findByRole('radio', { name: /Return #14/ })
    expect(within(dialog).queryByText(/Already refunded item/)).not.toBeInTheDocument()
    expect(within(dialog).queryByText(/Exchange item/)).not.toBeInTheDocument()
    await u.click(radio)
    expect(await within(dialog).findByText(/Still refundable on this payment: ₹148/)).toBeInTheDocument()
    await u.type(within(dialog).getByLabelText(/^Amount/), '200')
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    expect(await within(dialog).findByText(/cannot be more than the refundable balance of ₹148/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await u.clear(within(dialog).getByLabelText(/^Amount/))
    await u.type(within(dialog).getByLabelText(/^Amount/), '100')
    await u.type(within(dialog).getByLabelText(/^Reason/), 'Good condition')
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    await waitFor(() => expect(bodies).toEqual([{ returnId: 14, amount: 100, reason: 'Good condition' }]))
    expect(await screen.findByRole('heading', { name: 'Refund #5' })).toBeInTheDocument()
  })

  it('creates a refund for a cancelled prepaid order and lists only online orders', async () => {
    serveCandidates()
    const bodies: unknown[] = []
    const orderQueries: string[] = []
    server.use(
      http.get(`${API}/admin/orders`, ({ request }) => {
        orderQueries.push(new URL(request.url).search)
        return ok(page([orderRow({ id: 302, orderNumber: 'MD-20261120-11111', status: 'CANCELLED', paymentMethod: 'ONLINE', paymentStatus: 'CAPTURED', total: 900 }), orderRow({ id: 303, orderNumber: 'MD-20261120-22222', status: 'CANCELLED', paymentMethod: 'COD' })]))
      }),
      http.post(`${API}/admin/refunds`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(refund({ returnId: undefined }), 201)
      }),
    )
    renderApp('/refunds')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Create refund' }))
    const dialog = screen.getByRole('dialog', { name: 'Create refund' })
    await u.selectOptions(within(dialog).getByLabelText('Refund for'), 'order')
    expect(within(dialog).getByText(/already opens a full refund/)).toBeInTheDocument()
    await u.click(await within(dialog).findByRole('radio', { name: /MD-20261120-11111/ }))
    expect(within(dialog).queryByText(/MD-20261120-22222/)).not.toBeInTheDocument()
    expect(orderQueries[0]).toBe('?status=CANCELLED&page=0&size=50')
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    await waitFor(() => expect(bodies).toEqual([{ orderId: 302 }]))
    expect(await screen.findByRole('heading', { name: 'Refund #5' })).toBeInTheDocument()
  })

  it('shows the server rejections of the amount and of a duplicate refund', async () => {
    serveCandidates()
    let calls = 0
    server.use(
      http.post(`${API}/admin/refunds`, () => {
        calls++
        return calls === 1 ? fail(422, 'REFUND_EXCEEDS_PAYMENT', 'Amount exceeds what is refundable.') : fail(409, 'REFUND_ALREADY_EXISTS', 'Exists.')
      }),
    )
    renderApp('/refunds')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Create refund' }))
    const dialog = screen.getByRole('dialog', { name: 'Create refund' })
    await u.click(await within(dialog).findByRole('radio', { name: /Return #14/ }))
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    expect(await within(dialog).findByText(/Amount exceeds what is refundable\. Check the refundable balance/)).toBeInTheDocument()
    await u.click(within(dialog).getByRole('button', { name: 'Create refund' }))
    expect(await within(dialog).findByText(/already has an open or completed refund/)).toBeInTheDocument()
  })

  it('explains when no return is waiting for a refund', async () => {
    serveCandidates([])
    renderApp('/refunds')
    await userEvent.click(await screen.findByRole('button', { name: 'Create refund' }))
    expect(await screen.findByText(/No received return is waiting for a refund/)).toBeInTheDocument()
  })
})

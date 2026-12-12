import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { ORDER_NUMBER, pageOf, returnOptions, returnRequest } from '../../test/accountFixtures'
import { API, fail, ok } from '../../test/fixtures'
import { server } from '../../test/server'
import { renderApp } from '../../test/utils'
import { makeReturnSchema, toReturnBody } from './returnSchema'
import { returnStatusLabel, returnStatusTone, returnStepIndex } from './returnStatus'

describe('return form schema', () => {
  const schema = makeReturnSchema(returnOptions())
  const valid = { orderItemId: '611', quantity: '2', type: 'RETURN' as const, reason: 'WRONG_SIZE', comments: '' }

  it('accepts a returnable line, a quantity within what is left and a listed reason', () => {
    expect(schema.safeParse(valid).success).toBe(true)
  })

  it('rejects a line with nothing left, a quantity above the returnable one and an unknown reason', () => {
    expect(schema.safeParse({ ...valid, orderItemId: '612' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, quantity: '4' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, quantity: '0' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, quantity: '1.5' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, reason: 'BECAUSE' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, orderItemId: '' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, reason: '' }).success).toBe(false)
  })

  it('requires comments for OTHER and limits them to 1000 characters', () => {
    expect(schema.safeParse({ ...valid, reason: 'OTHER', comments: '   ' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, reason: 'OTHER', comments: 'It is faded' }).success).toBe(true)
    expect(schema.safeParse({ ...valid, comments: 'x'.repeat(1001) }).success).toBe(false)
  })

  it('builds the request body with numbers and without empty comments', () => {
    expect(toReturnBody({ ...valid, comments: '  ' })).toEqual({ orderItemId: 611, quantity: 2, type: 'RETURN', reason: 'WRONG_SIZE' })
    expect(toReturnBody({ ...valid, type: 'EXCHANGE', comments: ' Runs small ' })).toMatchObject({ type: 'EXCHANGE', comments: 'Runs small' })
  })

  it('labels return statuses and finds the step of a request', () => {
    expect(returnStatusLabel('PICKED_UP')).toBe('Picked up')
    expect(returnStatusLabel('CLOSED')).toBe('Completed')
    expect(returnStatusTone('REJECTED')).toBe('danger')
    expect(returnStepIndex('RECEIVED')).toBe(3)
    expect(returnStepIndex('REJECTED')).toBe(-1)
  })
})

function serveOptions(options = returnOptions()) {
  server.use(http.get(`${API}/orders/${ORDER_NUMBER}/return-options`, () => ok(options)))
}

describe('return request page', () => {
  it('lists the lines, disables the ones with nothing to return and explains why', async () => {
    serveOptions()
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    const radios = await screen.findAllByRole('radio', { name: /Block Print Kurti 1|Chanderi Dupatta/ })
    expect(radios).toHaveLength(2)
    expect(radios[0]).toBeEnabled()
    expect(radios[1]).toBeDisabled()
    expect(screen.getByText('A request for this item is already open.')).toBeInTheDocument()
    expect(screen.getByText(/accepted for 7 days after delivery/)).toBeInTheDocument()
  })

  it('preselects the only returnable line', async () => {
    serveOptions()
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    expect(await screen.findByRole('radio', { name: /Block Print Kurti 1/ })).toBeChecked()
  })

  it('shows inline validation for a missing item and reason, and calls nothing', async () => {
    const base = returnOptions()
    serveOptions({ ...base, items: base.items.map((i) => ({ ...i, returnableQuantity: 1, hasOpenRequest: false })) })
    let called = false
    server.use(http.post(`${API}/orders/${ORDER_NUMBER}/returns`, () => ((called = true), ok(returnRequest(1), 201))))
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Choose the item you want to send back')).toBeInTheDocument()
    expect(screen.getByText('Choose a reason', { selector: 'p' })).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('requires a comment for the reason "Something else"', async () => {
    serveOptions()
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: /Block Print Kurti 1/ }))
    await u.selectOptions(screen.getByLabelText('Reason'), 'OTHER')
    await u.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText(/Please tell us more when the reason is/)).toBeInTheDocument()
  })

  it('submits a return (item, quantity, type, reason, comments) and opens the new request', async () => {
    serveOptions()
    let body: unknown
    server.use(
      http.post(`${API}/orders/${ORDER_NUMBER}/returns`, async ({ request }) => {
        body = await request.json()
        return ok(returnRequest(14, { quantity: 2, comments: 'Runs small' }), 201)
      }),
      http.get(`${API}/returns/14`, () => ok(returnRequest(14, { quantity: 2, comments: 'Runs small' }))),
    )
    const { router } = renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: /Block Print Kurti 1/ }))
    // The quantity choices follow the line: at most what is still returnable (3).
    const qty = screen.getByLabelText('Quantity')
    expect(within(qty).getAllByRole('option').map((o) => o.textContent)).toEqual(['1', '2', '3'])
    await u.selectOptions(qty, '2')
    await u.selectOptions(screen.getByLabelText('Reason'), 'WRONG_SIZE')
    await u.type(screen.getByLabelText('Comments (optional)'), 'Runs small')
    await u.click(screen.getByRole('button', { name: 'Send request' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/account/returns/14'))
    expect(body).toEqual({ orderItemId: 611, quantity: 2, type: 'RETURN', reason: 'WRONG_SIZE', comments: 'Runs small' })
    expect(await screen.findByText(/Your return request has been sent/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Return request #14' })).toBeInTheDocument()
  })

  it('submits an exchange', async () => {
    serveOptions()
    let body: Record<string, unknown> = {}
    server.use(
      http.post(`${API}/orders/${ORDER_NUMBER}/returns`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok(returnRequest(15, { type: 'EXCHANGE' }), 201)
      }),
      http.get(`${API}/returns/15`, () => ok(returnRequest(15, { type: 'EXCHANGE' }))),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: /Block Print Kurti 1/ }))
    await u.click(screen.getByRole('radio', { name: 'Exchange' }))
    await u.selectOptions(screen.getByLabelText('Reason'), 'DAMAGED_OR_DEFECTIVE')
    await u.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByRole('heading', { name: 'Exchange request #15' })).toBeInTheDocument()
    expect(body).toMatchObject({ type: 'EXCHANGE', quantity: 1, reason: 'DAMAGED_OR_DEFECTIVE' })
  })

  it('shows a server refusal in a banner and re-reads the options', async () => {
    let reads = 0
    server.use(
      http.get(`${API}/orders/${ORDER_NUMBER}/return-options`, () => {
        reads++
        return ok(returnOptions())
      }),
      http.post(`${API}/orders/${ORDER_NUMBER}/returns`, () => fail(409, 'RETURN_ALREADY_OPEN', 'A request for this item is already open.')),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: /Block Print Kurti 1/ }))
    await u.selectOptions(screen.getByLabelText('Reason'), 'WRONG_SIZE')
    await u.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A request for this item is already open.')
    await waitFor(() => expect(reads).toBeGreaterThanOrEqual(2))
  })

  it('maps COMMENTS_REQUIRED from the server to the comments field', async () => {
    serveOptions()
    server.use(http.post(`${API}/orders/${ORDER_NUMBER}/returns`, () => fail(400, 'COMMENTS_REQUIRED', 'Comments are required')))
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: /Block Print Kurti 1/ }))
    await u.selectOptions(screen.getByLabelText('Reason'), 'WRONG_SIZE')
    await u.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText(/Please tell us more when the reason is/)).toBeInTheDocument()
  })

  it('explains why an order is not eligible instead of showing the form', async () => {
    serveOptions(returnOptions({ eligible: false, reasonCode: 'RETURN_WINDOW_EXPIRED', reasonMessage: 'The 7-day return window has ended.', items: [] }))
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    expect(await screen.findByText('The 7-day return window has ended.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument()
  })

  it('shows not-found and error states', async () => {
    server.use(http.get(`${API}/orders/${ORDER_NUMBER}/return-options`, () => fail(404, 'ORDER_NOT_FOUND', 'Order not found')))
    renderApp(`/account/orders/${ORDER_NUMBER}/return`, 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'We could not find that order' })).toBeInTheDocument()
  })
})

describe('returns list', () => {
  it('lists requests with their status and a link to each', async () => {
    server.use(
      http.get(`${API}/returns`, () => ok(pageOf([returnRequest(14), returnRequest(15, { status: 'REJECTED', type: 'EXCHANGE', productName: 'Chanderi Dupatta' })]))),
    )
    renderApp('/account/returns', 'CUSTOMER')
    const list = await screen.findByRole('list', { name: 'Your returns' })
    expect(within(list).getByText('Requested')).toBeInTheDocument()
    expect(within(list).getByText('Rejected')).toBeInTheDocument()
    expect(within(list).getByText('Chanderi Dupatta')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View return request for Block Print Kurti 1' })).toHaveAttribute('href', '/account/returns/14')
  })

  it('shows an empty state and an error with retry', async () => {
    server.use(http.get(`${API}/returns`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp('/account/returns', 'CUSTOMER')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    server.use(http.get(`${API}/returns`, () => ok(pageOf([]))))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'No returns or exchanges' })).toBeInTheDocument()
  })
})

describe('return detail', () => {
  it('shows progress, the store note and refunds', async () => {
    server.use(
      http.get(`${API}/returns/14`, () =>
        ok(
          returnRequest(14, {
            status: 'RECEIVED',
            adminNote: 'Please keep the tags on',
            comments: 'Runs small',
            refunds: [{ id: 5, amount: 999, status: 'REFUNDED', processedAt: '2026-11-28T10:00:00.000Z' }],
          }),
        ),
      ),
    )
    renderApp('/account/returns/14', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'Return request #14' })).toBeInTheDocument()
    expect(screen.getByText('Please keep the tags on')).toBeInTheDocument()
    expect(screen.getByText('Your comments: Runs small')).toBeInTheDocument()
    expect(screen.getByText('(current step)')).toBeInTheDocument()
    expect(screen.getByText(/₹999\.00 · Refunded/)).toBeInTheDocument()
    expect(screen.queryByText(/Your return request has been sent/)).not.toBeInTheDocument()
  })

  it('shows a rejected request with the reason from the store', async () => {
    server.use(http.get(`${API}/returns/16`, () => ok(returnRequest(16, { status: 'REJECTED', adminNote: 'The item was worn.' }))))
    renderApp('/account/returns/16', 'CUSTOMER')
    expect(await screen.findByText('This request was not accepted.')).toBeInTheDocument()
    expect(screen.getByText('The item was worn.')).toBeInTheDocument()
  })

  it('shows not-found for an unknown request', async () => {
    server.use(http.get(`${API}/returns/99`, () => fail(404, 'RETURN_NOT_FOUND', 'Return not found')))
    renderApp('/account/returns/99', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'We could not find that request' })).toBeInTheDocument()
  })
})

import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import type { AdminCoupon } from './types'

function coupon(over: Partial<AdminCoupon> = {}): AdminCoupon {
  return {
    id: 5,
    code: 'WELCOME10',
    description: '10% off your first order',
    type: 'PERCENT',
    value: 10,
    maxDiscount: 300,
    minOrderAmount: 999,
    usageLimit: 100,
    perUserLimit: 1,
    usedCount: 12,
    enabled: true,
    status: 'ACTIVE',
    createdAt: '2026-11-18T09:12:44Z',
    updatedAt: '2026-11-18T09:12:44Z',
    ...over,
  }
}

describe('Coupons list', () => {
  it('lists coupons with discount, usage and status', async () => {
    server.use(http.get(`${API}/admin/coupons`, () => ok(page([coupon(), coupon({ id: 6, code: 'FLAT200', type: 'FIXED', value: 200, maxDiscount: undefined, usageLimit: undefined, usedCount: 0, status: 'SCHEDULED' })]))))
    renderApp('/coupons')
    const table = await screen.findByRole('table', { name: 'Coupons' })
    expect(await within(table).findByText('WELCOME10')).toBeInTheDocument()
    expect(within(table).getByText('10% off, up to ₹300')).toBeInTheDocument()
    expect(within(table).getAllByText('Min. order ₹999').length).toBeGreaterThan(0)
    expect(within(table).getByText('12 / 100')).toBeInTheDocument()
    expect(within(table).getByText('₹200 off')).toBeInTheDocument()
    expect(within(table).getByText('0 / unlimited')).toBeInTheDocument()
    expect(within(table).getByText('Scheduled')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /New coupon/ })).toHaveAttribute('href', '/coupons/new')
  })

  it('filters by search and availability using the enabled parameter', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/coupons`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([coupon()]))
      }),
    )
    renderApp('/coupons')
    const u = userEvent.setup()
    await screen.findByText('WELCOME10')
    await u.selectOptions(screen.getByLabelText('Availability'), 'false')
    await waitFor(() => expect(queries.at(-1)).toBe('?enabled=false&page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search coupons' }), 'wel')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=wel&enabled=false&page=0&size=20'))
  })

  it('toggles a coupon on and off through the API', async () => {
    const bodies: unknown[] = []
    server.use(
      http.get(`${API}/admin/coupons`, () => ok(page([coupon()]))),
      http.patch(`${API}/admin/coupons/5/enabled`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(coupon({ enabled: false, status: 'DISABLED' }))
      }),
    )
    renderApp('/coupons')
    const toggle = await screen.findByRole('switch', { name: 'Enable WELCOME10' })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(bodies).toEqual([{ enabled: false }]))
    expect(await screen.findByText('WELCOME10 is disabled.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Enable WELCOME10' })).not.toBeChecked())
    expect(within(screen.getByRole('table', { name: 'Coupons' })).getByText('Disabled')).toBeInTheDocument()
  })

  it('shows the server message when the toggle fails and keeps the old state', async () => {
    server.use(
      http.get(`${API}/admin/coupons`, () => ok(page([coupon()]))),
      http.patch(`${API}/admin/coupons/5/enabled`, () => fail(404, 'COUPON_NOT_FOUND', 'Coupon not found.')),
    )
    renderApp('/coupons')
    await userEvent.click(await screen.findByRole('switch', { name: 'Enable WELCOME10' }))
    expect(await screen.findByText('Coupon not found.')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Enable WELCOME10' })).toBeChecked()
  })

  it('deletes after confirmation', async () => {
    let deleted = 0
    server.use(
      http.get(`${API}/admin/coupons`, () => ok(page(deleted ? [] : [coupon()]))),
      http.delete(`${API}/admin/coupons/5`, () => {
        deleted++
        return ok(null)
      }),
    )
    renderApp('/coupons')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete WELCOME10' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete coupon?' })
    await u.click(within(dialog).getByRole('button', { name: 'Delete coupon' }))
    await waitFor(() => expect(deleted).toBe(1))
    expect(await screen.findByText('WELCOME10 was deleted.')).toBeInTheDocument()
    expect(await screen.findByText('No coupons yet')).toBeInTheDocument()
  })

  it('explains that a used coupon cannot be deleted and suggests disabling it', async () => {
    server.use(
      http.get(`${API}/admin/coupons`, () => ok(page([coupon()]))),
      http.delete(`${API}/admin/coupons/5`, () => fail(409, 'COUPON_IN_USE', 'Coupon is in use.')),
    )
    renderApp('/coupons')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete WELCOME10' }))
    const dialog = screen.getByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Delete coupon' }))
    expect(await within(dialog).findByText(/already been used on orders.*Disable it instead/)).toBeInTheDocument()
  })
})

describe('Coupon form', () => {
  it('validates inline before sending anything', async () => {
    const bodies: unknown[] = []
    server.use(
      http.post(`${API}/admin/coupons`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(coupon(), 201)
      }),
    )
    renderApp('/coupons/new')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Create coupon' }))
    expect(await screen.findByText('Enter a coupon code.')).toBeInTheDocument()
    expect(screen.getByText('Enter the discount percentage.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
    await u.type(screen.getByLabelText(/^Code/), 'save10')
    await u.type(screen.getByLabelText(/^Percentage/), '150')
    await u.click(screen.getByRole('button', { name: 'Create coupon' }))
    expect(await screen.findByText('A percentage must be between 1 and 100.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('creates a percent coupon with dates and limits and returns to the list', async () => {
    const bodies: Record<string, unknown>[] = []
    server.use(
      http.post(`${API}/admin/coupons`, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return ok(coupon({ code: 'SAVE10' }), 201)
      }),
      http.get(`${API}/admin/coupons`, () => ok(page([coupon({ code: 'SAVE10' })]))),
    )
    renderApp('/coupons/new')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText(/^Code/), 'save10')
    await u.type(screen.getByLabelText(/^Percentage/), '10')
    await u.type(screen.getByLabelText(/^Maximum discount/), '300')
    await u.type(screen.getByLabelText(/^Minimum order/), '999')
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2026-11-01T10:00' } })
    fireEvent.change(screen.getByLabelText('Expires'), { target: { value: '2026-12-31T23:59' } })
    await u.type(screen.getByLabelText('Total usage limit'), '100')
    await u.type(screen.getByLabelText('Limit per customer'), '1')
    await u.click(screen.getByRole('button', { name: 'Create coupon' }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      code: 'SAVE10',
      description: null,
      type: 'PERCENT',
      value: 10,
      maxDiscount: 300,
      minOrderAmount: 999,
      startsAt: new Date('2026-11-01T10:00').toISOString(),
      expiresAt: new Date('2026-12-31T23:59').toISOString(),
      usageLimit: 100,
      perUserLimit: 1,
      enabled: true,
    })
    expect(await screen.findByText('SAVE10 was created.')).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Coupons' })).toBeInTheDocument()
  })

  it('hides the maximum discount for a fixed coupon and sends null', async () => {
    const bodies: Record<string, unknown>[] = []
    server.use(
      http.post(`${API}/admin/coupons`, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return ok(coupon(), 201)
      }),
      http.get(`${API}/admin/coupons`, () => ok(page([]))),
    )
    renderApp('/coupons/new')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText(/^Code/), 'flat200')
    await u.type(screen.getByLabelText(/^Maximum discount/), '500')
    await u.selectOptions(screen.getByLabelText(/^Type/), 'FIXED')
    expect(screen.queryByLabelText(/^Maximum discount/)).not.toBeInTheDocument()
    await u.type(screen.getByLabelText(/^Amount/), '200')
    await u.click(screen.getByRole('button', { name: 'Create coupon' }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ code: 'FLAT200', type: 'FIXED', value: 200, maxDiscount: null })
  })

  it('puts server errors next to their fields', async () => {
    server.use(http.post(`${API}/admin/coupons`, () => fail(409, 'COUPON_CODE_EXISTS', 'A coupon with this code already exists.')))
    renderApp('/coupons/new')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText(/^Code/), 'save10')
    await u.type(screen.getByLabelText(/^Percentage/), '10')
    await u.click(screen.getByRole('button', { name: 'Create coupon' }))
    expect(await screen.findByText('A coupon with this code already exists.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Code/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('edits an existing coupon with a full PUT body', async () => {
    const bodies: Record<string, unknown>[] = []
    server.use(
      http.get(`${API}/admin/coupons/5`, () => ok(coupon())),
      http.put(`${API}/admin/coupons/5`, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return ok(coupon({ value: 15 }))
      }),
      http.get(`${API}/admin/coupons`, () => ok(page([coupon()]))),
    )
    renderApp('/coupons/5/edit')
    const u = userEvent.setup()
    const value = await screen.findByLabelText(/^Percentage/)
    expect(value).toHaveValue('10')
    expect(screen.getByText(/has been used on/)).toHaveTextContent('12 orders')
    await u.clear(value)
    await u.type(value, '15')
    await u.click(screen.getByRole('button', { name: 'Save coupon' }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ code: 'WELCOME10', type: 'PERCENT', value: 15, maxDiscount: 300, minOrderAmount: 999, usageLimit: 100, perUserLimit: 1, enabled: true })
    expect(await screen.findByText('WELCOME10 was saved.')).toBeInTheDocument()
  })
})

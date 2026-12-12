import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import type { CustomerDetail, CustomerListItem } from './types'

function item(over: Partial<CustomerListItem> = {}): CustomerListItem {
  return {
    id: 8,
    name: 'Asha Rao',
    email: 'asha@example.com',
    phone: '9876543210',
    status: 'ACTIVE',
    emailVerified: false,
    lastLoginAt: '2026-11-19T10:00:00Z',
    createdAt: '2026-10-01T08:00:00Z',
    orderCount: 3,
    lifetimeValue: 1250,
    lastOrderAt: '2026-11-18T12:00:00Z',
    ...over,
  }
}

function detail(over: Partial<CustomerDetail> = {}): CustomerDetail {
  return {
    ...item(),
    addresses: [{ id: 4, fullName: 'Asha Rao', phone: '9876543210', line1: '1 Rose Lane', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001', type: 'HOME', isDefault: true }],
    lastOrder: { id: 31, orderNumber: 'MD-20261118-48213', status: 'PLACED', paymentMethod: 'COD', paymentStatus: 'COD_PENDING', totalAmount: 250, itemCount: 2, placedAt: '2026-11-18T12:00:00Z' },
    ...over,
  }
}

const customerOrders = [{ id: 31, orderNumber: 'MD-20261118-48213', status: 'DELIVERED', paymentMethod: 'COD', paymentStatus: 'COD_COLLECTED', totalAmount: 250, itemCount: 2, placedAt: '2026-11-18T12:00:00Z' }]

describe('Customers list', () => {
  it('lists customers with order count and lifetime value', async () => {
    server.use(http.get(`${API}/admin/customers`, () => ok(page([item(), item({ id: 9, name: 'Ravi K', email: 'ravi@example.com', status: 'BLOCKED', orderCount: 0, lifetimeValue: 0, lastOrderAt: undefined })]))))
    renderApp('/customers')
    const table = await screen.findByRole('table', { name: 'Customers' })
    expect(await within(table).findByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/customers/8')
    expect(within(table).getByText('₹1,250')).toBeInTheDocument()
    expect(within(table).getByText('Blocked')).toBeInTheDocument()
  })

  it('sends search, status and sort as the API expects', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/customers`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([item()]))
      }),
    )
    renderApp('/customers')
    const u = userEvent.setup()
    await screen.findByText('Asha Rao')
    expect(queries[0]).toBe('?page=0&size=20')
    await u.selectOptions(screen.getByLabelText('Status'), 'BLOCKED')
    await waitFor(() => expect(queries.at(-1)).toBe('?status=BLOCKED&page=0&size=20'))
    await u.click(screen.getByRole('button', { name: 'Customer' }))
    await waitFor(() => expect(decodeURIComponent(queries.at(-1) ?? '')).toBe('?status=BLOCKED&sort=name,asc&page=0&size=20'))
    await u.click(screen.getByRole('button', { name: 'Customer' }))
    await waitFor(() => expect(decodeURIComponent(queries.at(-1) ?? '')).toBe('?status=BLOCKED&sort=name,desc&page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search customers' }), 'asha')
    await waitFor(() => expect(decodeURIComponent(queries.at(-1) ?? '')).toBe('?q=asha&status=BLOCKED&sort=name,desc&page=0&size=20'))
  })

  it('shows an error banner with retry', async () => {
    server.use(http.get(`${API}/admin/customers`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp('/customers')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('Customer detail', () => {
  function serve(c: CustomerDetail = detail()) {
    server.use(
      http.get(`${API}/admin/customers/8`, () => ok(c)),
      http.get(`${API}/admin/customers/8/orders`, () => ok(page(customerOrders))),
    )
  }

  it('shows stats, addresses and orders', async () => {
    serve()
    renderApp('/customers/8')
    expect(await screen.findByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument()
    expect(screen.getByText('Lifetime value')).toBeInTheDocument()
    expect(screen.getByText('1 Rose Lane')).toBeInTheDocument()
    expect(screen.getByText('Default')).toBeInTheDocument()
    const orders = await screen.findByRole('table', { name: 'Orders of this customer' })
    expect(await within(orders).findByRole('link', { name: 'MD-20261118-48213' })).toHaveAttribute('href', '/orders/31')
  })

  it('blocks only after a confirmation and shows the new status', async () => {
    serve()
    const bodies: unknown[] = []
    server.use(
      http.patch(`${API}/admin/customers/8/status`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(detail({ status: 'BLOCKED' }))
      }),
    )
    renderApp('/customers/8')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Block customer' }))
    const dialog = screen.getByRole('dialog', { name: 'Block this customer?' })
    expect(bodies).toHaveLength(0)
    await u.click(within(dialog).getByRole('button', { name: 'Block customer' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'BLOCKED' }]))
    expect(await screen.findByRole('button', { name: 'Unblock customer' })).toBeInTheDocument()
    expect(screen.getByText('Blocked')).toBeInTheDocument()
  })

  it('unblocks a blocked customer', async () => {
    serve(detail({ status: 'BLOCKED' }))
    const bodies: unknown[] = []
    server.use(
      http.patch(`${API}/admin/customers/8/status`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(detail({ status: 'ACTIVE' }))
      }),
    )
    renderApp('/customers/8')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Unblock customer' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Unblock' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'ACTIVE' }]))
    expect(await screen.findByRole('button', { name: 'Block customer' })).toBeInTheDocument()
  })

  it('shows the server rule inside the dialog when blocking is refused', async () => {
    serve()
    server.use(http.patch(`${API}/admin/customers/8/status`, () => fail(422, 'CANNOT_MODIFY_OWN_ACCOUNT', 'You cannot change your own account.')))
    renderApp('/customers/8')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Block customer' }))
    const dialog = screen.getByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Block customer' }))
    expect(await within(dialog).findByText('You cannot change your own account.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Unblock customer' })).not.toBeInTheDocument()
  })

  it('shows an error banner when the customer does not exist', async () => {
    server.use(http.get(`${API}/admin/customers/8`, () => fail(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.')))
    renderApp('/customers/8')
    expect(await screen.findByRole('alert')).toHaveTextContent('Customer not found.')
  })
})

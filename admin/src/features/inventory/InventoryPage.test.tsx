import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { inventoryRow } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'

describe('Inventory page', () => {
  it('lists stock with on hand, reserved, available and a status', async () => {
    server.use(
      http.get(`${API}/admin/inventory`, () =>
        ok(page([inventoryRow(), inventoryRow({ variantId: 56, sku: 'SKU-LOW', onHand: 3, reserved: 0, available: 3, lowStock: true }), inventoryRow({ variantId: 57, sku: 'SKU-OUT', onHand: 0, available: 0, reserved: 0, lowStock: true })])),
      ),
    )
    renderApp('/inventory')
    const table = await screen.findByRole('table', { name: 'Inventory by variant' })
    expect(await within(table).findByText('MD-KUR-89VP6M-M-RED')).toBeInTheDocument()
    expect(within(table).getByText('In stock')).toBeInTheDocument()
    expect(within(table).getByText('Low stock')).toBeInTheDocument()
    expect(within(table).getByText('Out of stock')).toBeInTheDocument()
  })

  it('sends the search and the low-stock filter', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/inventory`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([inventoryRow()]))
      }),
    )
    renderApp('/inventory')
    const u = userEvent.setup()
    await screen.findByText('MD-KUR-89VP6M-M-RED')
    expect(queries[0]).toBe('?page=0&size=20')
    await u.click(screen.getByLabelText('Low stock only'))
    await waitFor(() => expect(queries.at(-1)).toBe('?lowStock=true&page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search inventory' }), 'red')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=red&lowStock=true&page=0&size=20'))
  })

  it('requires a reason and a non-zero change before adjusting stock, then sends delta and reason', async () => {
    const bodies: unknown[] = []
    server.use(
      http.get(`${API}/admin/inventory`, () => ok(page([inventoryRow()]))),
      http.patch(`${API}/admin/inventory/55`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(inventoryRow({ onHand: 9, available: 7 }))
      }),
    )
    renderApp('/inventory')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /Adjust Aurora Kurti M Red/ }))
    const dialog = screen.getByRole('dialog', { name: 'Adjust stock' })
    await u.click(within(dialog).getByRole('button', { name: 'Update stock' }))
    expect(await within(dialog).findByText(/Enter how many units/)).toBeInTheDocument()
    expect(within(dialog).getByText(/A reason is required/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await u.type(within(dialog).getByLabelText(/^change/i), '-3')
    expect(within(dialog).getByText('New on-hand stock: 9')).toBeInTheDocument()
    await u.click(within(dialog).getByRole('button', { name: 'Update stock' }))
    expect(await within(dialog).findByText(/A reason is required/)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await u.type(within(dialog).getByLabelText(/^reason/i), 'Damaged in storage')
    await u.click(within(dialog).getByRole('button', { name: 'Update stock' }))
    await waitFor(() => expect(bodies).toEqual([{ delta: -3, reason: 'Damaged in storage' }]))
    expect(await screen.findByText('Stock updated: 9 on hand.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(screen.getByRole('table')).getByText('7')).toBeInTheDocument()
  })

  it('shows the server rule when stock would drop below the reserved quantity', async () => {
    server.use(
      http.get(`${API}/admin/inventory`, () => ok(page([inventoryRow({ onHand: 12, reserved: 0, available: 12 })]))),
      http.patch(`${API}/admin/inventory/55`, () => fail(422, 'INSUFFICIENT_STOCK', 'Stock would drop below what is reserved.')),
    )
    renderApp('/inventory')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /Adjust Aurora Kurti/ }))
    const dialog = screen.getByRole('dialog')
    await u.type(within(dialog).getByLabelText(/^change/i), '-4')
    await u.type(within(dialog).getByLabelText(/^reason/i), 'Audit')
    await u.click(within(dialog).getByRole('button', { name: 'Update stock' }))
    expect(await within(dialog).findByText('Stock would drop below what is reserved.')).toBeInTheDocument()
  })

  it('opens the movement history in a drawer', async () => {
    server.use(
      http.get(`${API}/admin/inventory`, () => ok(page([inventoryRow()]))),
      http.get(`${API}/admin/inventory/55/movements`, () =>
        ok(
          page([
            { id: 2, variantId: 55, type: 'COMMIT', quantity: 1, reference: 'MD-20261118-48213', actorUserId: 4, createdAt: '2026-11-18T10:00:00Z' },
            { id: 1, variantId: 55, type: 'ADJUST', quantity: 12, note: 'Initial stock', actorUserId: 2, createdAt: '2026-11-17T10:00:00Z' },
          ]),
        ),
      ),
    )
    renderApp('/inventory')
    await userEvent.click(await screen.findByRole('button', { name: /History Aurora Kurti/ }))
    const drawer = screen.getByRole('dialog', { name: 'Stock history' })
    expect(await within(drawer).findByText('Initial stock')).toBeInTheDocument()
    expect(within(drawer).getByText('MD-20261118-48213')).toBeInTheDocument()
    expect(within(drawer).getByText('+12')).toBeInTheDocument()
    expect(within(drawer).getByText('Adjustment')).toBeInTheDocument()
  })

  it('shows an empty history state', async () => {
    server.use(http.get(`${API}/admin/inventory`, () => ok(page([inventoryRow()]))), http.get(`${API}/admin/inventory/55/movements`, () => ok(page([]))))
    renderApp('/inventory')
    await userEvent.click(await screen.findByRole('button', { name: /History Aurora Kurti/ }))
    expect(await screen.findByText('No stock movements yet')).toBeInTheDocument()
  })
})

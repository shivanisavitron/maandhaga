import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { listItem, referenceHandlers } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'

describe('Products list', () => {
  it('lists products with price, discount, stock and status', async () => {
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products`, () => ok(page([listItem(), listItem({ id: 6, name: 'Bela Saree', status: 'DRAFT', totalAvailable: 0, mrp: 1000, salePrice: 1000, discountPct: 0 })]))),
    )
    renderApp('/products')
    const table = await screen.findByRole('table', { name: 'Products' })
    expect(await within(table).findByText('Aurora Kurti')).toBeInTheDocument()
    expect(within(table).getByText(/25% off/)).toBeInTheDocument()
    expect(within(table).getByText('Out of stock')).toBeInTheDocument()
    expect(within(table).getByText('Draft')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit Aurora Kurti' })).toHaveAttribute('href', '/products/5')
  })

  it('sends search, status and category filters to the API and resets to the first page', async () => {
    const queries: string[] = []
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([listItem()]))
      }),
    )
    renderApp('/products')
    const u = userEvent.setup()
    await screen.findByText('Aurora Kurti')
    await u.selectOptions(screen.getByLabelText('Status'), 'DRAFT')
    await u.selectOptions(await screen.findByLabelText('Category'), '1')
    await u.type(screen.getByRole('searchbox', { name: 'Search products' }), 'aurora')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=aurora&status=DRAFT&categoryId=1&page=0&size=20'))
  })

  it('shows a filtered empty state', async () => {
    server.use(...referenceHandlers, http.get(`${API}/admin/products`, () => ok(page([]))))
    renderApp('/products')
    expect(await screen.findByText('No products yet')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'ARCHIVED')
    expect(await screen.findByText('Try a different search or clear the filters.')).toBeInTheDocument()
  })

  it('shows an error banner and retries', async () => {
    let calls = 0
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products`, () => {
        calls++
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(page([listItem()]))
      }),
    )
    renderApp('/products')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Aurora Kurti')).toBeInTheDocument()
  })

  it('archives after confirmation, restores a draft and publishes drafts', async () => {
    const statuses: string[] = []
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products`, () =>
        ok(page([listItem({ id: 5, name: 'Active One', status: 'ACTIVE' }), listItem({ id: 6, name: 'Draft One', status: 'DRAFT' }), listItem({ id: 7, name: 'Old One', status: 'ARCHIVED' })])),
      ),
      http.patch(`${API}/admin/products/:id/status`, async ({ request, params }) => {
        statuses.push(`${params.id}:${((await request.json()) as { status: string }).status}`)
        return ok({})
      }),
    )
    renderApp('/products')
    const u = userEvent.setup()
    await screen.findByText('Active One')
    // Row actions depend on status.
    expect(screen.queryByRole('button', { name: 'Publish Active One' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore Active One' })).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Archive Active One' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive product' }))
    await waitFor(() => expect(statuses).toContain('5:ARCHIVED'))
    await u.click(screen.getByRole('button', { name: 'Publish Draft One' }))
    await waitFor(() => expect(statuses).toContain('6:ACTIVE'))
    await u.click(screen.getByRole('button', { name: 'Restore Old One' }))
    await waitFor(() => expect(statuses).toContain('7:DRAFT'))
  })

  it('tells the admin when a delete turned into an archive because of orders', async () => {
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products`, () => ok(page([listItem()]))),
      http.delete(`${API}/admin/products/5`, () => ok({ id: 5, deleted: false, archived: true })),
    )
    renderApp('/products')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete Aurora Kurti' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete product' }))
    expect(await screen.findByText(/has orders, so it was archived instead of deleted/)).toBeInTheDocument()
  })

  it('keeps the dialog open and shows the server message when a status change is refused', async () => {
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products`, () => ok(page([listItem()]))),
      http.delete(`${API}/admin/products/5`, () => fail(409, 'CONFLICT', 'This product cannot be deleted right now.')),
    )
    renderApp('/products')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete Aurora Kurti' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete product' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('This product cannot be deleted right now.')
  })
})

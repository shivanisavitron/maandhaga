import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { listItem } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import { validateCollection, type Collection, type CollectionProduct } from './api'

function c(over: Partial<Collection> & Pick<Collection, 'id' | 'name' | 'slug'>): Collection {
  return { sortOrder: over.id, active: true, productCount: 0, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', ...over }
}

const list = [c({ id: 1, name: 'Festive Edit', slug: 'festive-edit', productCount: 2 }), c({ id: 2, name: 'Everyday', slug: 'everyday', active: false })]
const members: CollectionProduct[] = [
  { productId: 12, name: 'Aurora Kurti', slug: 'aurora-kurti', status: 'ACTIVE', sortOrder: 0 },
  { productId: 7, name: 'Draft Dress', slug: 'draft-dress', status: 'DRAFT', sortOrder: 1 },
]

describe('collection logic', () => {
  it('validates name, slug form and image URL', () => {
    expect(validateCollection({ name: '', slug: 'Bad Slug', description: '', imageUrl: 'ftp://x', active: true })).toEqual({
      name: 'Name is required',
      slug: 'Use lower-case letters, digits and single hyphens',
      imageUrl: 'Must be a /media or /placeholders path, or an https URL',
    })
    expect(validateCollection({ name: 'A', slug: '', description: '', imageUrl: '', active: true })).toEqual({})
  })
})

describe('Collections page', () => {
  it('lists collections with product counts', async () => {
    server.use(http.get(`${API}/admin/cms/collections`, () => ok(list)))
    renderApp('/collections', 'SUPER_ADMIN')
    expect(await screen.findByText('Festive Edit')).toBeInTheDocument()
    expect(screen.getByText('2 products')).toBeInTheDocument()
    expect(screen.getByText('0 products')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Active: Everyday' })).not.toBeChecked()
  })

  it('creates a collection and maps SLUG_TAKEN onto the slug field', async () => {
    server.use(
      http.get(`${API}/admin/cms/collections`, () => ok(list)),
      http.post(`${API}/admin/cms/collections`, () => fail(409, 'SLUG_TAKEN', 'A collection with this slug already exists')),
    )
    renderApp('/collections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click((await screen.findAllByRole('button', { name: 'Add collection' }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Add collection' })
    await u.type(within(dialog).getByLabelText(/^Name/), 'Festive Edit')
    await u.type(within(dialog).getByLabelText('Slug'), 'festive-edit')
    await u.click(within(dialog).getByRole('button', { name: 'Add collection' }))
    expect(await within(dialog).findByText('A collection with this slug already exists')).toBeInTheDocument()
  })

  it('reorders collections', async () => {
    let body: unknown
    server.use(
      http.get(`${API}/admin/cms/collections`, () => ok(list)),
      http.put(`${API}/admin/cms/collections/reorder`, async ({ request }) => {
        body = await request.json()
        return ok([list[1], list[0]])
      }),
    )
    renderApp('/collections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move down Festive Edit' }))
    await waitFor(() => expect(body).toEqual({ ids: [2, 1] }))
  })

  it('edits the products: search, add, move, remove, then saves the ordered product ids', async () => {
    let put: unknown
    let searchQuery: string | null = null
    server.use(
      http.get(`${API}/admin/cms/collections`, () => ok(list)),
      http.get(`${API}/admin/cms/collections/1/products`, () => ok(members)),
      http.get(`${API}/admin/products`, ({ request }) => {
        searchQuery = new URL(request.url).searchParams.get('q')
        return ok(page([listItem({ id: 12, name: 'Aurora Kurti' }), listItem({ id: 30, name: 'Banarasi Saree', skuBase: 'MD-SAR-1' })]))
      }),
      http.put(`${API}/admin/cms/collections/1/products`, async ({ request }) => {
        put = await request.json()
        return ok([])
      }),
    )
    renderApp('/collections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Products of Festive Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Products in Festive Edit' })
    expect(await within(dialog).findByText('In this collection (2)')).toBeInTheDocument()
    expect(within(dialog).getByText(/not active/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Save products' })).toBeDisabled()
    // Already-added products cannot be added twice.
    expect(await within(dialog).findByRole('button', { name: 'Aurora Kurti is already added' })).toBeDisabled()
    await u.type(within(dialog).getByLabelText('Search products'), 'sari')
    await waitFor(() => expect(searchQuery).toBe('sari'))
    await u.click(await within(dialog).findByRole('button', { name: 'Add Banarasi Saree' }))
    expect(within(dialog).getByText('In this collection (3)')).toBeInTheDocument()
    await u.click(within(dialog).getByRole('button', { name: 'Move up Banarasi Saree' }))
    await u.click(within(dialog).getByRole('button', { name: 'Remove Draft Dress' }))
    await u.click(within(dialog).getByRole('button', { name: 'Save products' }))
    await waitFor(() => expect(put).toEqual({ productIds: [12, 30] }))
    expect(await screen.findByText('Festive Edit products saved.')).toBeInTheDocument()
  })

  it('confirms before deleting', async () => {
    let deleted = false
    server.use(
      http.get(`${API}/admin/cms/collections`, () => ok(deleted ? [list[1]] : list)),
      http.delete(`${API}/admin/cms/collections/1`, () => ((deleted = true), ok(null))),
    )
    renderApp('/collections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete Festive Edit' }))
    await u.click(within(screen.getByRole('dialog', { name: 'Delete collection?' })).getByRole('button', { name: 'Delete collection' }))
    await waitFor(() => expect(screen.queryByText('Festive Edit')).not.toBeInTheDocument())
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { categories } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'

function useCategories() {
  server.use(http.get(`${API}/admin/categories`, () => ok(categories)))
}

describe('Categories page', () => {
  it('lists categories parent-first with status and product counts', async () => {
    useCategories()
    renderApp('/categories')
    const table = await screen.findByRole('table', { name: 'Categories' })
    await within(table).findByText('Anarkali')
    const rows = within(table).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Kurtis')
    expect(rows[2]).toHaveTextContent('Anarkali')
    expect(rows[2]).toHaveTextContent('in Kurtis')
    expect(within(table).getByText('Inactive')).toBeInTheDocument()
  })

  it('filters by name on the client', async () => {
    useCategories()
    renderApp('/categories')
    await screen.findByText('Sarees')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search categories' }), 'saree')
    await waitFor(() => expect(screen.queryByText('Kurtis')).not.toBeInTheDocument())
    expect(screen.getByText('Sarees')).toBeInTheDocument()
  })

  it('creates a category with parent and flags', async () => {
    useCategories()
    let body: unknown
    server.use(
      http.post(`${API}/admin/categories`, async ({ request }) => {
        body = await request.json()
        return ok(categories[0], 201)
      }),
    )
    renderApp('/categories')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'New category' }))
    const dialog = screen.getByRole('dialog', { name: 'New category' })
    await u.type(within(dialog).getByLabelText(/^name/i), 'Dupattas')
    await u.selectOptions(within(dialog).getByLabelText('Parent category'), '1')
    await u.type(within(dialog).getByLabelText('Sort order'), '7')
    await u.click(within(dialog).getByLabelText('Show on the home page'))
    await u.click(within(dialog).getByRole('button', { name: 'Create category' }))
    await waitFor(() =>
      expect(body).toEqual({ name: 'Dupattas', slug: null, parentId: 1, imageUrl: null, description: null, sortOrder: 7, active: true, showOnHome: true }),
    )
    expect(await screen.findByText('Category created.')).toBeInTheDocument()
  })

  it('validates the name inline', async () => {
    useCategories()
    renderApp('/categories')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'New category' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create category' }))
    expect(await screen.findByText('Name is required')).toBeInTheDocument()
  })

  it('does not offer the category itself or its descendants as a parent', async () => {
    useCategories()
    renderApp('/categories')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit Kurtis' }))
    const parent = within(screen.getByRole('dialog', { name: 'Edit category' })).getByLabelText('Parent category')
    const options = within(parent).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['None (top level)', 'Sarees'])
  })

  it('maps a duplicate slug to the slug field', async () => {
    useCategories()
    server.use(http.put(`${API}/admin/categories/3`, () => fail(409, 'SLUG_TAKEN', 'This slug is already taken.')))
    renderApp('/categories')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit Sarees' }))
    const dialog = screen.getByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByText('This slug is already taken.')).toBeInTheDocument()
  })

  it('deletes after confirmation and shows the in-use rule from the server', async () => {
    useCategories()
    server.use(http.delete(`${API}/admin/categories/3`, () => fail(409, 'CATEGORY_IN_USE', 'The category still has products or sub-categories.')))
    renderApp('/categories')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete Sarees' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete category?' })
    await u.click(within(dialog).getByRole('button', { name: 'Delete category' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The category still has products or sub-categories.')
  })
})

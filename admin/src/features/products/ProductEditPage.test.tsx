import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { product, referenceHandlers } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'

function useProduct(p = product()) {
  server.use(...referenceHandlers, http.get(`${API}/admin/products/${p.id}`, () => ok(p)))
}

describe('Product edit page', () => {
  it('loads the product into the form with its variants and images', async () => {
    useProduct()
    renderApp('/products/5')
    expect(await screen.findByDisplayValue('Aurora Kurti')).toBeInTheDocument()
    expect(screen.getByLabelText(/^mrp/i)).toHaveValue('2000')
    expect(screen.getByLabelText('SKU for M Red')).toHaveValue('MD-KUR-89VP6M-M-RED')
    expect(screen.getByText('Primary')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Aurora Kurti' })).toBeInTheDocument()
  })

  it('shows an error banner with retry when the product cannot be loaded', async () => {
    let calls = 0
    server.use(
      ...referenceHandlers,
      http.get(`${API}/admin/products/5`, () => {
        calls++
        return calls === 1 ? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.') : ok(product())
      }),
    )
    renderApp('/products/5')
    expect(await screen.findByRole('alert')).toHaveTextContent('Product not found.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByDisplayValue('Aurora Kurti')).toBeInTheDocument()
  })

  it('saves details with the version and all three flags', async () => {
    useProduct()
    let body: Record<string, unknown> = {}
    server.use(
      http.put(`${API}/admin/products/5`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok(product({ name: 'Aurora Kurti II', version: 4 }))
      }),
    )
    renderApp('/products/5')
    const u = userEvent.setup()
    const name = await screen.findByDisplayValue('Aurora Kurti')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    await u.clear(name)
    await u.type(name, 'Aurora Kurti II')
    await u.click(screen.getByLabelText(/^Featured/))
    await u.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Product saved.')).toBeInTheDocument()
    expect(body).toMatchObject({ name: 'Aurora Kurti II', version: 3, featured: true, festive: false, newArrival: true, categoryId: 1, mrp: 2000, salePrice: 1500 })
    expect(body).not.toHaveProperty('variants')
    expect(body).not.toHaveProperty('skuBase')
  })

  it('offers a reload when somebody else changed the product (stale version)', async () => {
    useProduct()
    server.use(http.put(`${API}/admin/products/5`, () => fail(409, 'STALE_PRODUCT', 'Changed by someone else.')))
    renderApp('/products/5')
    const u = userEvent.setup()
    const name = await screen.findByDisplayValue('Aurora Kurti')
    await u.type(name, '!')
    await u.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/changed this product while you were editing/i)).toBeInTheDocument()
    server.use(http.get(`${API}/admin/products/5`, () => ok(product({ name: 'Fresh name', version: 9 }))))
    await u.click(screen.getByRole('button', { name: 'Reload product' }))
    expect(await screen.findByDisplayValue('Fresh name')).toBeInTheDocument()
  })

  it('saves a variant row on its own with a price override and clears it with null', async () => {
    useProduct()
    const bodies: unknown[] = []
    server.use(
      http.put(`${API}/admin/products/5/variants/55`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(product())
      }),
    )
    renderApp('/products/5')
    const u = userEvent.setup()
    const price = await screen.findByLabelText('Price override for M Red')
    const save = screen.getByRole('button', { name: 'Save variant M Red' })
    expect(save).toBeDisabled()
    await u.type(price, '2600')
    expect(await screen.findByText('Cannot be higher than the MRP')).toBeInTheDocument()
    expect(save).toBeDisabled()
    await u.clear(price)
    await u.type(price, '1400')
    await u.click(save)
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({ sku: 'MD-KUR-89VP6M-M-RED', priceOverride: 1400, active: true, lowStockThreshold: null })
  })

  it('adds new variants from the matrix, skipping the ones that exist', async () => {
    useProduct()
    const bodies: unknown[] = []
    server.use(
      http.post(`${API}/admin/products/5/variants`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(product(), 201)
      }),
    )
    renderApp('/products/5')
    const u = userEvent.setup()
    await screen.findByDisplayValue('Aurora Kurti')
    const addSection = screen.getByRole('region', { name: 'Add variants' })
    await u.click(within(addSection).getByRole('button', { name: 'M' }))
    await u.click(within(addSection).getByRole('button', { name: /Red/ }))
    // M / Red already exists, so nothing new is offered yet.
    expect(within(addSection).getByRole('button', { name: 'Add variants' })).toBeDisabled()
    await u.click(within(addSection).getByRole('button', { name: /Blue/ }))
    await u.clear(within(addSection).getByLabelText('Initial stock for M Blue'))
    await u.type(within(addSection).getByLabelText('Initial stock for M Blue'), '8')
    await u.click(within(addSection).getByRole('button', { name: 'Add 1 variant' }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ sizeId: 1, colorId: 11, initialStock: 8, active: true })
  })

  it('changes the primary image, reorders and removes images through the image endpoints', async () => {
    useProduct()
    const calls: string[] = []
    server.use(
      http.patch(`${API}/admin/products/5/images/32`, async ({ request }) => {
        calls.push(`PATCH ${JSON.stringify(await request.json())}`)
        return ok(product())
      }),
      http.delete(`${API}/admin/products/5/images/32`, () => {
        calls.push('DELETE')
        return ok(product({ images: [product().images[0]] }))
      }),
    )
    renderApp('/products/5')
    const u = userEvent.setup()
    await screen.findByDisplayValue('Aurora Kurti')
    // The primary image can never move above itself; the second one cannot move up past it either.
    expect(screen.getByRole('button', { name: 'Move image 2 earlier' })).toBeDisabled()
    await u.click(screen.getByRole('button', { name: 'Make image 2 primary' }))
    await waitFor(() => expect(calls).toContain('PATCH {"primary":true}'))
    await u.selectOptions(screen.getByLabelText('Colour of image 2'), '10')
    await waitFor(() => expect(calls).toContain('PATCH {"colorId":10}'))
    await u.selectOptions(screen.getByLabelText('Colour of image 2'), '')
    await waitFor(() => expect(calls).toContain('PATCH {"clearColor":true}'))
    await u.click(screen.getByRole('button', { name: 'Delete image 2' }))
    await u.click(screen.getByRole('button', { name: 'Remove image' }))
    await waitFor(() => expect(calls).toContain('DELETE'))
  })

  it('reorders images with the arrows by sending every image id in the new order', async () => {
    const base = product()
    const three = product({ images: [...base.images, { id: 33, url: '/placeholders/product-3.svg', sortOrder: 2, primary: false }] })
    useProduct(three)
    let order: unknown
    server.use(
      http.put(`${API}/admin/products/5/images/order`, async ({ request }) => {
        order = await request.json()
        return ok(three)
      }),
    )
    renderApp('/products/5')
    await screen.findByDisplayValue('Aurora Kurti')
    await userEvent.click(screen.getByRole('button', { name: 'Move image 3 earlier' }))
    await waitFor(() => expect(order).toEqual({ imageIds: [31, 33, 32] }))
  })

  it('archives from the header after confirmation and shows Restore', async () => {
    useProduct()
    server.use(http.patch(`${API}/admin/products/5/status`, () => ok(product({ status: 'ARCHIVED' }))))
    renderApp('/products/5')
    const u = userEvent.setup()
    await screen.findByDisplayValue('Aurora Kurti')
    await u.click(screen.getByRole('button', { name: 'Archive' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive product' }))
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument()
  })

  it('reports when a delete archived the product because it has orders', async () => {
    useProduct()
    server.use(http.delete(`${API}/admin/products/5`, () => ok({ id: 5, deleted: false, archived: true })))
    renderApp('/products/5')
    const u = userEvent.setup()
    await screen.findByDisplayValue('Aurora Kurti')
    await u.click(screen.getByRole('button', { name: 'Delete' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete product' }))
    expect(await screen.findByText(/has orders, so it was archived/i)).toBeInTheDocument()
  })

  it('shows a not-found state for an invalid id', async () => {
    renderApp('/products/abc')
    expect(await screen.findByText('Product not found')).toBeInTheDocument()
  })
})

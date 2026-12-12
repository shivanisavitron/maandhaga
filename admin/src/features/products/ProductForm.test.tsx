import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { categories, colors, product, sizes } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, parseMultipart, renderWithProviders } from '../../test/utils'
import { ProductForm } from './components/ProductForm'

function setup() {
  return renderWithProviders(<ProductForm categories={categories} sizes={sizes} colors={colors} />, { path: '/products/new' })
}

async function fillBasics(u: ReturnType<typeof userEvent.setup>) {
  await u.type(screen.getByLabelText(/product name/i), 'Aurora Kurti')
  await u.selectOptions(screen.getByLabelText(/^category/i), '1')
  await u.type(screen.getByLabelText(/^mrp/i), '2000')
  await u.type(screen.getByLabelText(/^sale price/i), '1500')
}

describe('ProductForm (create)', () => {
  it('shows the discount percentage live while typing prices', async () => {
    setup()
    const u = userEvent.setup()
    await u.type(screen.getByLabelText(/^mrp/i), '2000')
    await u.type(screen.getByLabelText(/^sale price/i), '1500')
    expect(screen.getByText(/25%/)).toBeInTheDocument()
    await u.clear(screen.getByLabelText(/^sale price/i))
    await u.type(screen.getByLabelText(/^sale price/i), '1000')
    expect(screen.getByText(/50%/)).toBeInTheDocument()
  })

  it('blocks submission and explains what is missing', async () => {
    let posted = 0
    server.use(
      http.post(`${API}/admin/products`, () => {
        posted++
        return ok(product(), 201)
      }),
    )
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('Choose a category', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getAllByText(/Enter an amount above 0/)).toHaveLength(2)
    expect(posted).toBe(0)
  })

  it('rejects a sale price higher than the MRP before calling the API', async () => {
    setup()
    const u = userEvent.setup()
    await fillBasics(u)
    await u.clear(screen.getByLabelText(/^sale price/i))
    await u.type(screen.getByLabelText(/^sale price/i), '2500')
    await u.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText('Sale price cannot be higher than the MRP')).toBeInTheDocument()
  })

  it('creates the product with its variant matrix and initial stock, then opens the edit page', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/admin/products`, async ({ request }) => {
        body = await request.json()
        return ok(product({ id: 7 }), 201)
      }),
    )
    const { router } = setup()
    const u = userEvent.setup()
    await fillBasics(u)
    await u.click(screen.getByLabelText('New arrival'))
    await u.click(screen.getByRole('button', { name: 'M' }))
    await u.click(screen.getByRole('button', { name: /Red/ }))
    await u.click(screen.getByRole('button', { name: /Blue/ }))
    const row = screen.getByRole('table', { name: 'Variants to create' })
    expect(within(row).getAllByRole('row')).toHaveLength(3) // header + 2 combinations
    await u.clear(screen.getByLabelText('Initial stock for M Red'))
    await u.type(screen.getByLabelText('Initial stock for M Red'), '12')
    await u.type(screen.getByLabelText('Price override for M Blue'), '1400')

    await u.click(screen.getByRole('button', { name: 'Create product' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/products/7'))
    expect(body).toEqual({
      name: 'Aurora Kurti',
      slug: null,
      description: null,
      fabric: null,
      careInstructions: null,
      categoryId: 1,
      mrp: 2000,
      salePrice: 1500,
      status: 'DRAFT',
      featured: false,
      festive: false,
      newArrival: true,
      skuBase: null,
      variants: [
        { sizeId: 1, colorId: 11, sku: null, priceOverride: 1400, active: true, initialStock: 0 },
        { sizeId: 1, colorId: 10, sku: null, priceOverride: null, active: true, initialStock: 12 },
      ],
    })
    expect(await screen.findByText('Product created.')).toBeInTheDocument()
  })

  it('blocks a variant price override above the MRP', async () => {
    setup()
    const u = userEvent.setup()
    await fillBasics(u)
    await u.click(screen.getByRole('button', { name: 'M' }))
    await u.click(screen.getByRole('button', { name: /Red/ }))
    await u.type(screen.getByLabelText('Price override for M Red'), '2500')
    await u.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText('Cannot be higher than the MRP')).toBeInTheDocument()
  })

  it('does not let an active product be created without variants', async () => {
    setup()
    const u = userEvent.setup()
    await fillBasics(u)
    await u.selectOptions(screen.getByLabelText(/^status/i), 'ACTIVE')
    await u.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText(/at least one variant/i)).toBeInTheDocument()
  })

  it('shows API field errors next to the field (slug already taken)', async () => {
    server.use(http.post(`${API}/admin/products`, () => fail(409, 'SLUG_TAKEN', 'That slug is already used by another product.')))
    setup()
    const u = userEvent.setup()
    await fillBasics(u)
    await u.type(screen.getByLabelText(/^slug/i), 'aurora-kurti')
    await u.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText('That slug is already used by another product.')).toBeInTheDocument()
  })

  it('uploads staged images after the product exists, first one as primary', async () => {
    const uploads: { primary: string | null; colorId: string | null; count: number }[] = []
    server.use(
      http.post(`${API}/admin/products`, () => ok(product({ id: 7 }), 201)),
      http.post(`${API}/admin/products/7/images`, async ({ request }) => {
        const { fields, files } = parseMultipart(await request.text())
        uploads.push({ primary: fields.primary ?? null, colorId: fields.colorId ?? null, count: files.filter((f) => f.field === 'files').length })
        return ok(product({ id: 7 }), 201)
      }),
    )
    const { router } = setup()
    const u = userEvent.setup()
    await fillBasics(u)
    await u.upload(screen.getByLabelText('Choose product images'), [new File(['a'], 'front.png', { type: 'image/png' }), new File(['b'], 'back.png', { type: 'image/png' })])
    expect(screen.getAllByRole('img')).toHaveLength(2)
    expect(screen.getByText('Primary')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Create product' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/products/7'))
    expect(uploads).toEqual([
      { primary: 'true', colorId: null, count: 1 },
      { primary: null, colorId: null, count: 1 },
    ])
  })

  it('rejects images of the wrong type or size on the client', async () => {
    setup()
    const u = userEvent.setup({ applyAccept: false })
    await u.upload(screen.getByLabelText('Choose product images'), new File(['x'], 'doc.pdf', { type: 'application/pdf' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not a JPEG, PNG, WebP or GIF/)
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })
})

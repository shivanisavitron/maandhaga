import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, productCard, productDetail } from '../../test/fixtures'
import { renderApp } from '../../test/utils'
import { GUEST_CART_KEY } from '../cart/guestCart'

const review = { id: 3, rating: 5, title: 'Lovely', body: 'Great fabric and fit', reviewerName: 'Priya S.', verifiedPurchase: true, status: 'APPROVED', createdAt: '2026-11-19T10:15:30.123Z' }

function mockProduct(detail = productDetail()) {
  server.use(
    http.get(`${API}/products/${detail.slug}`, () => ok(detail)),
    http.get(`${API}/products/${detail.slug}/related`, () => ok([productCard(7), productCard(8)])),
    http.get(`${API}/products/${detail.slug}/reviews`, () => ok(page([review], { size: 5 }))),
  )
}

describe('product page', () => {
  it('shows name, SKU, prices, discount, details, related products and reviews', async () => {
    mockProduct()
    renderApp('/product/jaipur-kurti')
    expect(await screen.findByRole('heading', { level: 1, name: 'Jaipur Block Print Cotton Kurti' })).toBeInTheDocument()
    expect(screen.getByText('MD-KUR-7K3QX9')).toBeInTheDocument()
    expect(screen.getAllByText('₹999.00').length).toBeGreaterThan(0)
    expect(screen.getByText('₹1,499.00')).toBeInTheDocument()
    expect(screen.getAllByText('33% off').length).toBeGreaterThan(0)
    expect(screen.getByText('Pure cotton')).toBeInTheDocument()
    expect(screen.getByText('Machine wash cold.')).toBeInTheDocument()
    expect(await screen.findByText('Test Kurti 7')).toBeInTheDocument()
    expect(await screen.findByText('Great fabric and fit')).toBeInTheDocument()
    expect(screen.getByText(/Verified purchase/)).toBeInTheDocument()
  })

  it('writes title, canonical link and Product JSON-LD into the head', async () => {
    mockProduct()
    renderApp('/product/jaipur-kurti')
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(document.title).toBe('Jaipur Block Print Cotton Kurti | MAANDHAGA'))
    await waitFor(() => expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toMatch(/\/product\/jaipur-kurti$/))
    const script = await waitFor(() => {
      const el = document.querySelector('script[type="application/ld+json"]')
      expect(el).not.toBeNull()
      return el as HTMLScriptElement
    })
    const ld = JSON.parse(script.textContent ?? '{}')
    expect(ld).toMatchObject({
      '@type': 'Product',
      name: 'Jaipur Block Print Cotton Kurti',
      sku: 'MD-KUR-7K3QX9',
      offers: { priceCurrency: 'INR', price: '999.00', availability: 'https://schema.org/InStock' },
      aggregateRating: { ratingValue: '4.5', reviewCount: 2 },
    })
  })

  it('refuses to add to the bag without a size or colour and explains why', async () => {
    mockProduct()
    let posted = 0
    server.use(
      http.post(`${API}/cart/items`, () => {
        posted++
        return ok({})
      }),
    )
    renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText('Please select a size')).toBeInTheDocument()
    expect(screen.getByText('Please select a colour')).toBeInTheDocument()
    expect(posted).toBe(0)
    expect(window.localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })

  it('switches the gallery to the selected colour and disables sizes that are out of stock for it', async () => {
    mockProduct()
    renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByRole('list', { name: 'Product images' }).querySelectorAll('li')).toHaveLength(3)
    await u.click(screen.getByLabelText('Teal'))
    expect(screen.getByRole('list', { name: 'Product images' }).querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByLabelText('Size L, out of stock')).toBeDisabled()
    expect(screen.getByLabelText('Size M')).toBeEnabled()
  })

  it('shows the variant price, SKU and stock status once size and colour are chosen', async () => {
    mockProduct(productDetail({ variants: productDetail().variants.map((v) => (v.id === 57 ? { ...v, price: 899 } : v)) }))
    renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    await u.click(screen.getByLabelText('Teal'))
    await u.click(screen.getByLabelText('Size M'))
    expect(screen.getByTestId('stock-status')).toHaveTextContent('Only a few left')
    expect(screen.getAllByText('₹899.00').length).toBeGreaterThan(0)
    expect(screen.getByText('MD-KUR-M-TEAL')).toBeInTheDocument()
  })

  it('caps the quantity at the available stock of the chosen variant, also when the colour changes later', async () => {
    mockProduct()
    renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    const plus = screen.getByRole('button', { name: 'Increase quantity' })
    const quantityGroup = screen.getByRole('group', { name: 'Quantity' })
    // Mustard-M has 10 available: raise the quantity to 5 first.
    await u.click(screen.getByLabelText('Mustard'))
    await u.click(screen.getByLabelText('Size M'))
    for (let i = 0; i < 4; i++) await u.click(plus)
    expect(within(quantityGroup).getByText('5')).toBeInTheDocument()
    // Teal-M only has 2: the stepper (and the later add) must show the capped value, not 5.
    await u.click(screen.getByLabelText('Teal'))
    await u.click(screen.getByLabelText('Size M'))
    expect(within(quantityGroup).getByText('2')).toBeInTheDocument()
    expect(plus).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeEnabled()
  })

  it('adds the capped quantity when the colour was changed after raising the quantity', async () => {
    mockProduct()
    renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    await u.click(screen.getByLabelText('Mustard'))
    await u.click(screen.getByLabelText('Size M'))
    for (let i = 0; i < 4; i++) await u.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await u.click(screen.getByLabelText('Teal')) // size M stays selected and is in stock for Teal (2 left)
    await u.click(screen.getByRole('button', { name: 'Add to bag' }))
    await screen.findByText(/Added to your bag/)
    const stored = JSON.parse(window.localStorage.getItem(GUEST_CART_KEY) ?? '[]')
    expect(stored[0]).toMatchObject({ variantId: 57, quantity: 2 })
  })

  it('adds to the guest cart in localStorage when signed out (merge payload shape)', async () => {
    mockProduct()
    const { store } = renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    await u.click(screen.getByLabelText('Mustard'))
    await u.click(screen.getByLabelText('Size L'))
    await u.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await u.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText(/Added to your bag/)).toBeInTheDocument()
    const stored = JSON.parse(window.localStorage.getItem(GUEST_CART_KEY) ?? '[]')
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ variantId: 56, quantity: 2, productName: 'Jaipur Block Print Cotton Kurti', size: 'L', color: 'Mustard' })
    expect(store.getState().cart.guest).toHaveLength(1)
    // The bag icon shows the count and the drawer opened with the line.
    expect(screen.getByRole('button', { name: 'Open bag, 2 items' })).toBeInTheDocument()
    const drawer = await screen.findByRole('dialog', { name: 'Your bag' })
    expect(within(drawer).getByText('Jaipur Block Print Cotton Kurti')).toBeInTheDocument()
  })

  it('calls POST /cart/items with the variant id when signed in and shows server errors', async () => {
    mockProduct()
    const bodies: unknown[] = []
    let calls = 0
    server.use(
      http.post(`${API}/cart/items`, async ({ request }) => {
        bodies.push(await request.json())
        calls++
        if (calls === 1) return fail(422, 'INSUFFICIENT_STOCK', 'Only 1 left in stock.')
        return ok({ id: 1, items: [], itemCount: 3, summary: { subtotal: 0, discount: 0, shipping: 0, codFee: 0, taxIncluded: 0, total: 0, freeShippingThreshold: 1999, amountToFreeShipping: 0, hasIssues: false } })
      }),
    )
    const { store } = renderApp('/product/jaipur-kurti', 'CUSTOMER')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    await u.click(screen.getByLabelText('Mustard'))
    await u.click(screen.getByLabelText('Size M'))
    await u.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText('Only 1 left in stock.')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText(/Added to your bag/)).toBeInTheDocument()
    expect(bodies).toEqual([
      { variantId: 55, quantity: 1 },
      { variantId: 55, quantity: 1 },
    ])
    expect(store.getState().cart.cart?.itemCount).toBe(3)
    expect(window.localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })

  it('sends guests to the login page when they use the wishlist heart', async () => {
    mockProduct()
    const { router } = renderApp('/product/jaipur-kurti')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    await u.click(screen.getByRole('button', { name: 'Add Jaipur Block Print Cotton Kurti to wishlist', pressed: false }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.search).toBe('?next=%2Fproduct%2Fjaipur-kurti')
  })

  it('toggles the wishlist for a signed-in user', async () => {
    mockProduct()
    const wishlist = { items: [productCard(12, { slug: 'jaipur-kurti' })], count: 1 }
    let added = 0
    let removed = 0
    server.use(
      http.post(`${API}/wishlist/items`, () => {
        added++
        return ok(wishlist)
      }),
      http.delete(`${API}/wishlist/items/12`, () => {
        removed++
        return ok({ items: [], count: 0 })
      }),
    )
    renderApp('/product/jaipur-kurti', 'CUSTOMER')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    const full = screen.getByRole('button', { name: 'Add Jaipur Block Print Cotton Kurti to wishlist', pressed: false })
    await u.click(full)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove Jaipur Block Print Cotton Kurti from wishlist', pressed: true })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Wishlist, 1 items' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Remove Jaipur Block Print Cotton Kurti from wishlist' }))
    await waitFor(() => expect(removed).toBe(1))
    expect(added).toBe(1)
  })

  it('disables adding a sold-out product', async () => {
    mockProduct(productDetail({ inStock: false, variants: productDetail().variants.map((v) => ({ ...v, inStock: false, availableQty: 0 })) }))
    renderApp('/product/jaipur-kurti')
    const button = await screen.findByRole('button', { name: 'Out of stock' })
    expect(button).toBeDisabled()
  })

  it('shows the not found page for an unknown product', async () => {
    server.use(http.get(`${API}/products/nope`, () => fail(404, 'PRODUCT_NOT_FOUND', 'Product not found')))
    renderApp('/product/nope')
    expect(await screen.findByText('We could not find that page')).toBeInTheDocument()
  })

  it('shows a retryable error for other failures', async () => {
    server.use(http.get(`${API}/products/boom`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on our side.')))
    renderApp('/product/boom')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on our side.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

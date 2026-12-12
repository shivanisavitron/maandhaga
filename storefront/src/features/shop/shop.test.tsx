import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { server } from '../../test/server'
import { API, category, ok, page, productCard } from '../../test/fixtures'
import { renderApp } from '../../test/utils'

const filters = {
  sizes: [
    { id: 3, label: 'M', sortOrder: 30 },
    { id: 4, label: 'L', sortOrder: 40 },
  ],
  colors: [
    { id: 10, name: 'Mustard', hexCode: '#D4A017' },
    { id: 15, name: 'Teal', hexCode: '#2A7F80' },
  ],
  minPrice: 549,
  maxPrice: 9499,
}

/** Serves the shop endpoints and records every GET /products query string. */
function mockShop(items = [productCard(1), productCard(2), productCard(3)], extra: Partial<Parameters<typeof page>[1]> = {}) {
  const queries: URLSearchParams[] = []
  server.use(
    http.get(`${API}/categories`, () => ok([category(1, 'Kurtis', { description: 'Everyday and occasion kurtis.' }), category(2, 'Sarees')])),
    http.get(`${API}/products/filters`, () => ok(filters)),
    http.get(`${API}/products`, ({ request }) => {
      queries.push(new URL(request.url).searchParams)
      return ok(page(items, extra))
    }),
  )
  return queries
}

describe('shop page', () => {
  it('turns the URL into API parameters (limit is the page size, size is the size filter, page is 0-based)', async () => {
    const queries = mockShop()
    renderApp('/shop?category=kurtis&size=M,L&color=Teal&minPrice=500&maxPrice=2000&inStock=true&sort=price_asc&page=2&q=cotton')
    await screen.findByRole('heading', { name: 'Results for "cotton"' })
    await waitFor(() => expect(queries.length).toBeGreaterThan(0))
    const q = queries[0]
    expect(Object.fromEntries(q.entries())).toEqual({
      q: 'cotton',
      category: 'kurtis',
      size: 'M,L',
      color: 'Teal',
      minPrice: '500',
      maxPrice: '2000',
      inStock: 'true',
      sort: 'price_asc',
      page: '1',
      limit: '12',
    })
  })

  it('lists products, the result count and the category heading', async () => {
    mockShop()
    renderApp('/shop?category=kurtis')
    expect(await screen.findByRole('heading', { level: 1, name: 'Kurtis' })).toBeInTheDocument()
    expect(await screen.findByText('Test Kurti 1')).toBeInTheDocument()
    expect(screen.getByText('3 pieces')).toBeInTheDocument()
    expect(screen.getByText('Everyday and occasion kurtis.')).toBeInTheDocument()
  })

  it('applies a size filter, updating the URL and requesting page 0 again', async () => {
    const queries = mockShop()
    const { router } = renderApp('/shop?page=3')
    const u = userEvent.setup()
    await screen.findByText('Test Kurti 1')
    const sidebar = screen.getByRole('complementary', { name: 'Filters' })
    await u.click(await within(sidebar).findByLabelText('Size M'))
    await waitFor(() => expect(router.state.location.search).toBe('?size=M'))
    await waitFor(() => expect(queries.at(-1)?.get('size')).toBe('M'))
    expect(queries.at(-1)?.get('page')).toBe('0') // filter changes reset the page
    // The applied filter is shown as a removable chip.
    await u.click(screen.getByRole('button', { name: 'Remove filter Size M' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })

  it('filters by category, colour, availability and price range', async () => {
    const queries = mockShop()
    const { router } = renderApp('/shop')
    const u = userEvent.setup()
    await screen.findByText('Test Kurti 1')
    const sidebar = screen.getByRole('complementary', { name: 'Filters' })

    await u.click(await within(sidebar).findByRole('button', { name: /Sarees/ }))
    await waitFor(() => expect(router.state.location.search).toContain('category=sarees'))
    await u.click(within(sidebar).getByLabelText('Teal'))
    await u.click(within(sidebar).getByLabelText('In stock only'))
    await u.type(within(sidebar).getByLabelText('Minimum price'), '500')
    await u.type(within(sidebar).getByLabelText('Maximum price'), '2000')
    await u.click(within(sidebar).getByRole('button', { name: 'Apply price' }))

    await waitFor(() => {
      const last = queries.at(-1)
      expect(last?.get('category')).toBe('sarees')
      expect(last?.get('color')).toBe('Teal')
      expect(last?.get('inStock')).toBe('true')
      expect(last?.get('minPrice')).toBe('500')
      expect(last?.get('maxPrice')).toBe('2000')
    })
  })

  it('validates the price range inline', async () => {
    mockShop()
    renderApp('/shop')
    const u = userEvent.setup()
    await screen.findByText('Test Kurti 1')
    const sidebar = screen.getByRole('complementary', { name: 'Filters' })
    await u.type(await within(sidebar).findByLabelText('Minimum price'), '3000')
    await u.type(within(sidebar).getByLabelText('Maximum price'), '1000')
    await u.click(within(sidebar).getByRole('button', { name: 'Apply price' }))
    expect(await within(sidebar).findByRole('alert')).toHaveTextContent('Minimum cannot be higher than maximum')
  })

  it('sorts, sending the chosen sort only when picked', async () => {
    const queries = mockShop()
    renderApp('/shop?q=kurti')
    const u = userEvent.setup()
    await screen.findByText('Test Kurti 1')
    expect(queries[0].has('sort')).toBe(false) // relevance (server default) while searching
    await u.selectOptions(screen.getByLabelText('Sort by'), 'popular')
    await waitFor(() => expect(queries.at(-1)?.get('sort')).toBe('popular'))
    await u.selectOptions(screen.getByLabelText('Sort by'), 'relevance')
    await waitFor(() => expect(queries.at(-1)?.has('sort')).toBe(false))
  })

  it('paginates with a 1-based page in the URL', async () => {
    const queries = mockShop(undefined, { totalItems: 30, size: 12, totalPages: 3 })
    const { router } = renderApp('/shop')
    const u = userEvent.setup()
    await screen.findByText('Test Kurti 1')
    await u.click(screen.getByRole('button', { name: 'Page 2' }))
    await waitFor(() => expect(router.state.location.search).toBe('?page=2'))
    await waitFor(() => expect(queries.at(-1)?.get('page')).toBe('1'))
  })

  it('shows an empty state with a way back when nothing matches', async () => {
    mockShop([])
    const { router } = renderApp('/shop?size=XXL')
    const u = userEvent.setup()
    expect(await screen.findByText('No pieces found')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Clear search and filters' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })

  it('shows a retryable error banner', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/categories`, () => ok([])),
      http.get(`${API}/products/filters`, () => ok(filters)),
      http.get(`${API}/products`, () => {
        calls++
        return calls === 1 ? new HttpResponse(null, { status: 500 }) : ok(page([productCard(1)]))
      }),
    )
    renderApp('/shop')
    const u = userEvent.setup()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Test Kurti 1')).toBeInTheDocument()
  })
})

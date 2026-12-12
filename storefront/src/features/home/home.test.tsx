import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { server } from '../../test/server'
import { API, banner, category, ok, productCard } from '../../test/fixtures'
import { renderApp } from '../../test/utils'
import type { HomeData } from '../../types/catalog'

function homeData(overrides: Partial<HomeData> = {}): HomeData {
  return {
    heroBanners: [banner(1, { title: 'Elegance Woven in Tradition.' }), banner(2, { title: 'Festive Edit', cta1Label: 'Discover', cta1Url: '/shop?category=festive' })],
    festiveBanners: [],
    promoBanners: [],
    sections: [
      { key: 'categories', title: 'Shop by Category', subtitle: 'Find your perfect style', sortOrder: 10, config: {}, data: [category(1, 'Kurtis'), category(2, 'Sarees')] },
      { key: 'new_arrivals', title: 'New Arrivals', sortOrder: 20, config: {}, data: [productCard(1), productCard(2)] },
      { key: 'best_sellers', title: 'Best Sellers', sortOrder: 30, config: {}, data: [] },
      {
        key: 'festive',
        title: 'Festive Edit',
        sortOrder: 50,
        config: {},
        data: { banners: [banner(9, { placement: 'FESTIVE', title: 'Diwali Special', cta1Label: 'Explore Collection', cta1Url: '/shop?category=festive-collection' })], products: [productCard(3)] },
      },
      { key: 'testimonials', title: 'Words from Our Customers', sortOrder: 60, config: {}, data: [{ id: 1, customerName: 'Priya', location: 'Chennai', quote: 'Lovely fabric', rating: 5 }] },
      { key: 'newsletter', title: 'Stay in Touch', subtitle: 'Subscribe for new arrivals', sortOrder: 70, config: {}, data: {} },
      { key: 'something_new', title: 'Unknown section', sortOrder: 80, config: {}, data: [] },
    ],
    ...overrides,
  }
}

describe('home page', () => {
  it('renders the hero and every section in the order the API returns, skipping empty and unknown ones', async () => {
    server.use(http.get(`${API}/home`, () => ok(homeData())))
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Elegance Woven in Tradition.' })).toBeInTheDocument()
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    const order = ['Shop by Category', 'New Arrivals', 'Festive Edit', 'Words from Our Customers', 'Stay in Touch']
    const positions = order.map((t) => headings.indexOf(t))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(headings).not.toContain('Best Sellers') // empty data: skipped
    expect(headings).not.toContain('Unknown section')
  })

  it('follows a reordered section list', async () => {
    const data = homeData()
    data.sections = [data.sections[4], data.sections[1]] // testimonials first, then new arrivals
    server.use(http.get(`${API}/home`, () => ok(data)))
    renderApp('/')
    await screen.findByRole('heading', { name: 'Words from Our Customers' })
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.indexOf('Words from Our Customers')).toBeLessThan(headings.indexOf('New Arrivals'))
  })

  it('takes the call-to-action labels and links from the banner data', async () => {
    server.use(http.get(`${API}/home`, () => ok(homeData())))
    renderApp('/')
    await screen.findByRole('heading', { level: 1 })
    const slide = screen.getByRole('group', { name: '1 of 2' })
    expect(within(slide).getByRole('link', { name: 'Shop Now' })).toHaveAttribute('href', '/shop')
    expect(within(slide).getByRole('link', { name: 'Explore Collection' })).toHaveAttribute('href', '/shop?sort=newest')
    // The festive banner section uses its own banner CTAs.
    expect(screen.getAllByRole('link', { name: 'Explore Collection' }).some((a) => a.getAttribute('href') === '/shop?category=festive-collection')).toBe(true)
  })

  it('lets the visitor move through the hero slides', async () => {
    server.use(http.get(`${API}/home`, () => ok(homeData())))
    renderApp('/')
    const u = userEvent.setup()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByRole('group', { name: '1 of 2' })).not.toHaveAttribute('aria-hidden', 'true')
    await u.click(screen.getByRole('button', { name: 'Next slide' }))
    expect(screen.getByRole('group', { name: '2 of 2', hidden: true })).not.toHaveAttribute('aria-hidden', 'true')
    await u.click(screen.getByRole('button', { name: 'Go to slide 1' }))
    expect(screen.getByRole('group', { name: '1 of 2' })).not.toHaveAttribute('aria-hidden', 'true')
  })

  it('renders product cards with price, discount and links to the product page', async () => {
    server.use(http.get(`${API}/home`, () => ok(homeData())))
    renderApp('/')
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('Test Kurti 1'))
    expect(card).toBeDefined()
    expect(within(card as HTMLElement).getByRole('link', { name: 'Test Kurti 1' })).toHaveAttribute('href', '/product/kurti-1')
    expect(within(card as HTMLElement).getByText('₹999.00')).toBeInTheDocument()
    expect(within(card as HTMLElement).getByText('33% off')).toBeInTheDocument()
  })

  it('shows a retryable error banner when the API fails', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/home`, () => {
        calls++
        return calls === 1 ? new HttpResponse(null, { status: 500 }) : ok(homeData())
      }),
    )
    renderApp('/')
    const u = userEvent.setup()
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i)
    await u.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Elegance Woven in Tradition.' })).toBeInTheDocument()
  })

  it('falls back to a simple hero when the CMS has no live banner', async () => {
    server.use(http.get(`${API}/home`, () => ok(homeData({ heroBanners: [], sections: [] }))))
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Elegance Woven in Tradition.' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Shop Now' }).length).toBeGreaterThan(0)
  })
})

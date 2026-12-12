import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { cartActions } from '../../features/cart/slice'
import { wishlistActions } from '../../features/wishlist/slice'
import { server } from '../../test/server'
import { mockSiteConfig } from '../../test/defaults'
import { API, fail, ok, productCard, siteConfig } from '../../test/fixtures'
import { renderApp } from '../../test/utils'

const page = { slug: 'about', title: 'About us', bodyHtml: '<h2>Our story</h2><p>Woven in <strong>tradition</strong>.</p>', seoTitle: 'About MAANDHAGA', seoDescription: 'Who we are.' }

function mockAbout() {
  server.use(http.get(`${API}/pages/about`, () => ok(page)))
}

describe('site config and theme', () => {
  it('applies the CMS theme colours to :root and renders brand, announcement, menus and footer from config', async () => {
    mockAbout()
    mockSiteConfig(
      siteConfig({
        theme: { colors: { white: '#FFFFFF', beige: '#EFE6D8', nude: '#D8C3B0', charcoal: '#1A1A1A', muted: '#6B6B6B' } },
        announcement: { enabled: true, text: 'Festive sale is live', link: '/shop' },
      }),
    )
    renderApp('/pages/about')
    expect(await screen.findByRole('heading', { name: 'About us' })).toBeInTheDocument()
    await waitFor(() => expect(document.documentElement.style.getPropertyValue('--color-beige')).toBe('#EFE6D8'))
    expect(document.documentElement.style.getPropertyValue('--color-charcoal')).toBe('#1A1A1A')

    const announcement = screen.getByRole('region', { name: 'Announcement' })
    expect(within(announcement).getByRole('link', { name: 'Festive sale is live' })).toHaveAttribute('href', '/shop')
    const main = screen.getByRole('navigation', { name: 'Main' })
    expect(within(main).getByRole('link', { name: 'Sarees' })).toHaveAttribute('href', '/shop?category=sarees')
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'Shipping Policy' })).toHaveAttribute('href', '/pages/shipping-policy')
    expect(within(footer).getByRole('link', { name: 'hello@maandhaga.example' })).toHaveAttribute('href', 'mailto:hello@maandhaga.example')
    expect(within(footer).getByRole('link', { name: 'MAANDHAGA on Instagram' })).toHaveAttribute('href', 'https://instagram.com/maandhaga')
    // Empty social settings are skipped.
    expect(within(footer).queryByRole('link', { name: /Facebook/ })).not.toBeInTheDocument()
    expect(within(footer).getByText('Join the MAANDHAGA circle')).toBeInTheDocument()
  })

  it('hides the announcement bar when it is disabled and keeps working with the fallbacks if the config fails', async () => {
    mockAbout()
    server.use(http.get(`${API}/site/config`, () => fail(500, 'INTERNAL_ERROR', 'down')))
    renderApp('/pages/about')
    expect(await screen.findByRole('heading', { name: 'About us' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Announcement' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'MAANDHAGA home' })).toBeInTheDocument()
    // Fallback footer policy links are offered.
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Shipping Policy' })).toBeInTheDocument()
  })

  it('renders unsafe CMS links as plain text', async () => {
    mockAbout()
    const base = siteConfig()
    mockSiteConfig(siteConfig({ menus: { ...base.menus, HEADER: [{ label: 'Evil', url: 'javascript:alert(1)', openInNewTab: false }] } }))
    renderApp('/pages/about')
    await screen.findByRole('heading', { name: 'About us' })
    await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Main' })).getByText('Evil')).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Evil' })).not.toBeInTheDocument()
  })
})

describe('cms page', () => {
  it('renders the sanitised body and SEO fields', async () => {
    mockAbout()
    renderApp('/pages/about')
    expect(await screen.findByRole('heading', { level: 1, name: 'About us' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Our story' })).toBeInTheDocument()
    expect(screen.getByText('tradition').tagName).toBe('STRONG')
    await waitFor(() => expect(document.title).toBe('About MAANDHAGA | MAANDHAGA'))
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Who we are.')
  })

  it('shows the not found page for an unknown or unpublished page', async () => {
    server.use(http.get(`${API}/pages/ghost`, () => fail(404, 'NOT_FOUND', 'Page not found')))
    renderApp('/pages/ghost')
    expect(await screen.findByText('We could not find that page')).toBeInTheDocument()
  })

  it('shows the not found page for an unknown route', async () => {
    renderApp('/definitely/not/here')
    expect(await screen.findByText('We could not find that page')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue shopping' })).toHaveAttribute('href', '/shop')
  })
})

describe('navbar counts and cart drawer', () => {
  it('shows the bag and wishlist counts and opens the cart drawer from the bag button', async () => {
    mockAbout()
    const { store } = renderApp('/pages/about')
    const u = userEvent.setup()
    await screen.findByRole('heading', { name: 'About us' })
    expect(screen.getByRole('button', { name: 'Open bag' })).toBeInTheDocument()
    store.dispatch(cartActions.guestReplaced([{ variantId: 1, quantity: 3 }]))
    store.dispatch(wishlistActions.wishlistReceived({ items: [productCard(1), productCard(2)], count: 2 }))
    await u.click(await screen.findByRole('button', { name: 'Open bag, 3 items' }))
    expect(await screen.findByRole('dialog', { name: 'Your bag' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Wishlist, 2 items' })).toHaveAttribute('href', '/wishlist')
    await u.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('merges the guest cart into the account after sign-in (POST /cart/merge) and clears it', async () => {
    mockAbout()
    window.localStorage.setItem('maandhaga.guestCart.v1', JSON.stringify([{ variantId: 213, quantity: 2, productName: 'Kurti' }]))
    let merged: unknown
    server.use(
      http.post(`${API}/cart/merge`, async ({ request }) => {
        merged = await request.json()
        return ok({
          cart: { id: 41, items: [], itemCount: 2, summary: { subtotal: 0, discount: 0, shipping: 0, codFee: 0, taxIncluded: 0, total: 0, freeShippingThreshold: 1999, amountToFreeShipping: 0, hasIssues: false } },
          merged: [{ variantId: 213, requestedQuantity: 2, quantity: 2 }],
          skipped: [],
        })
      }),
    )
    const { store } = renderApp('/pages/about', 'CUSTOMER')
    await waitFor(() => expect(store.getState().cart.cart?.itemCount).toBe(2))
    expect(merged).toEqual({ items: [{ variantId: 213, quantity: 2 }] })
    expect(window.localStorage.getItem('maandhaga.guestCart.v1')).toBeNull()
    expect(store.getState().cart.guest).toEqual([])
  })

  it('loads the server cart (no merge) when there is no guest cart', async () => {
    mockAbout()
    let merges = 0
    server.use(
      http.post(`${API}/cart/merge`, () => {
        merges++
        return ok({})
      }),
      http.get(`${API}/cart`, () => ok({ id: 1, items: [], itemCount: 5, summary: { subtotal: 0, discount: 0, shipping: 0, codFee: 0, taxIncluded: 0, total: 0, freeShippingThreshold: 1999, amountToFreeShipping: 0, hasIssues: false } })),
    )
    const { store } = renderApp('/pages/about', 'CUSTOMER')
    await waitFor(() => expect(store.getState().cart.cart?.itemCount).toBe(5))
    expect(merges).toBe(0)
    expect(await screen.findByRole('button', { name: 'Open bag, 5 items' })).toBeInTheDocument()
  })
})

describe('search bar', () => {
  it('suggests products as you type and opens the chosen product', async () => {
    mockAbout()
    const queries: string[] = []
    server.use(
      http.get(`${API}/products/suggest`, ({ request }) => {
        queries.push(new URL(request.url).searchParams.get('q') ?? '')
        return ok([
          { name: 'Chikankari Straight Kurti', slug: 'chikankari-straight-kurti', price: 1699, categoryName: 'Kurtis' },
          { name: 'Chikankari Palazzo Suit', slug: 'chikankari-palazzo-suit', price: 2499, categoryName: 'Suits' },
        ])
      }),
    )
    const { router } = renderApp('/pages/about')
    const u = userEvent.setup()
    await screen.findByRole('heading', { name: 'About us' })
    const input = screen.getAllByRole('combobox', { name: 'Search products' })[0]
    await u.type(input, 'c') // below the 2 character minimum: no request
    await u.type(input, 'hik')
    const list = await screen.findByRole('listbox', { name: 'Search suggestions' })
    expect(within(list).getByText('Chikankari Straight Kurti')).toBeInTheDocument()
    expect(queries.every((q) => q.length >= 2)).toBe(true)
    await u.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/product/chikankari-palazzo-suit'))
  })

  it('searches the shop on Enter and lists "see all results"', async () => {
    mockAbout()
    server.use(
      http.get(`${API}/products/suggest`, () => ok([])),
      http.get(`${API}/categories`, () => ok([])),
      http.get(`${API}/products/filters`, () => ok({ sizes: [], colors: [] })),
      http.get(`${API}/products`, () => ok({ items: [], page: 0, size: 12, totalItems: 0, totalPages: 1 })),
    )
    const { router } = renderApp('/pages/about')
    const u = userEvent.setup()
    await screen.findByRole('heading', { name: 'About us' })
    const input = screen.getAllByRole('combobox', { name: 'Search products' })[0]
    await u.type(input, 'silk saree')
    expect(await screen.findByRole('option', { name: /No quick matches/ })).toBeInTheDocument()
    await u.keyboard('{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop'))
    expect(router.state.location.search).toBe('?q=silk%20saree')
  })
})

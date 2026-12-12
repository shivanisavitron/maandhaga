import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { API, fail, ok, productCard, productDetail, variant } from '../../test/fixtures'
import { cartItem, cartOf } from '../../test/commerceFixtures'
import { server } from '../../test/server'
import { renderApp } from '../../test/utils'
import type { ProductCardData } from '../../types/catalog'

function serveWishlist(initial: ProductCardData[]) {
  const state = { items: initial }
  const list = () => ({ items: state.items, count: state.items.length })
  server.use(
    http.get(`${API}/wishlist`, () => ok(list())),
    http.delete(`${API}/wishlist/items/:id`, ({ params }) => {
      state.items = state.items.filter((p) => p.id !== Number(params.id))
      return ok(list())
    }),
  )
  return state
}

const kurti = productCard(12, { slug: 'jaipur-kurti', name: 'Jaipur Block Print Cotton Kurti' })
const saree = productCard(13, { slug: 'silk-saree', name: 'Silk Saree', inStock: false })

describe('wishlist page', () => {
  it('asks guests to sign in instead of redirecting silently', async () => {
    renderApp('/wishlist')
    expect(await screen.findByText('Sign in to see your wishlist')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=%2Fwishlist')
  })

  it('lists the saved products, with a sold-out note instead of a move button', async () => {
    serveWishlist([kurti, saree])
    renderApp('/wishlist', 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'Jaipur Block Print Cotton Kurti' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Silk Saree' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Move Jaipur Block Print Cotton Kurti to bag' })).toBeInTheDocument()
    expect(screen.getByText('Currently sold out')).toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    serveWishlist([])
    renderApp('/wishlist', 'CUSTOMER')
    expect(await screen.findByText('Your wishlist is empty')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explore collection' })).toHaveAttribute('href', '/shop')
  })

  it('offers a retry when the wishlist cannot be loaded', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/wishlist`, () => {
        calls++
        return calls <= 2 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok({ items: [kurti], count: 1 })
      }),
    )
    renderApp('/wishlist', 'CUSTOMER')
    const u = userEvent.setup()
    await screen.findByText('Something went wrong on the server.')
    await u.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Jaipur Block Print Cotton Kurti' })).toBeInTheDocument()
  })
})

describe('move to bag', () => {
  it('adds a single-variant product straight away and removes it from the wishlist afterwards', async () => {
    const state = serveWishlist([kurti])
    const added: unknown[] = []
    server.use(
      http.get(`${API}/products/jaipur-kurti`, () =>
        ok(productDetail({ sizes: [{ id: 3, label: 'M', inStock: true }], colors: [{ id: 10, name: 'Mustard', hexCode: '#D4A017', inStock: true }], variants: [variant(55, 'M', 10, 'Mustard')] })),
      ),
      http.post(`${API}/cart/items`, async ({ request }) => {
        added.push(await request.json())
        return ok(cartOf([cartItem(1, { variantId: 55 })]))
      }),
    )
    const { store } = renderApp('/wishlist', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move Jaipur Block Print Cotton Kurti to bag' }))
    await waitFor(() => expect(state.items).toHaveLength(0))
    expect(added).toEqual([{ variantId: 55, quantity: 1 }])
    expect(await screen.findByText('Your wishlist is empty')).toBeInTheDocument()
    expect(store.getState().cart.cart?.itemCount).toBe(2)
  })

  it('asks for a size and colour when the product has options, then moves it', async () => {
    const state = serveWishlist([kurti])
    const added: unknown[] = []
    server.use(
      http.get(`${API}/products/jaipur-kurti`, () => ok(productDetail())),
      http.post(`${API}/cart/items`, async ({ request }) => {
        added.push(await request.json())
        return ok(cartOf([cartItem(1, { variantId: 55 })]))
      }),
    )
    renderApp('/wishlist', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move Jaipur Block Print Cotton Kurti to bag' }))
    const picker = await screen.findByRole('group', { name: 'Choose options for Jaipur Block Print Cotton Kurti' })

    await u.click(within(picker).getByRole('button', { name: 'Add to bag' }))
    expect(await within(picker).findByText('Please select a size')).toBeInTheDocument()
    expect(added).toEqual([])

    await u.click(within(picker).getByLabelText('Mustard'))
    await u.click(within(picker).getByLabelText('Size M'))
    await u.click(within(picker).getByRole('button', { name: 'Add to bag' }))
    await waitFor(() => expect(state.items).toHaveLength(0))
    expect(added).toEqual([{ variantId: 55, quantity: 1 }])
  })

  it('keeps the product on the wishlist and shows the server message when the bag refuses it', async () => {
    const state = serveWishlist([kurti])
    server.use(
      http.get(`${API}/products/jaipur-kurti`, () => ok(productDetail())),
      http.post(`${API}/cart/items`, () => fail(422, 'OUT_OF_STOCK', 'Sorry, that size just sold out.')),
    )
    renderApp('/wishlist', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move Jaipur Block Print Cotton Kurti to bag' }))
    const picker = await screen.findByRole('group', { name: 'Choose options for Jaipur Block Print Cotton Kurti' })
    await u.click(within(picker).getByLabelText('Mustard'))
    await u.click(within(picker).getByLabelText('Size M'))
    await u.click(within(picker).getByRole('button', { name: 'Add to bag' }))
    expect(await screen.findByText('Sorry, that size just sold out.')).toBeInTheDocument()
    expect(state.items).toHaveLength(1)
  })
})

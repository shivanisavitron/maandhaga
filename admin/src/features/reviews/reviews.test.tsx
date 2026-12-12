import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import type { AdminReview } from './types'

function review(over: Partial<AdminReview> = {}): AdminReview {
  return {
    id: 5,
    rating: 4,
    title: 'Lovely',
    body: 'Great fabric',
    status: 'PENDING',
    verifiedPurchase: true,
    createdAt: '2026-11-19T10:00:00Z',
    updatedAt: '2026-11-19T10:00:00Z',
    product: { id: 12, name: 'Chikankari Kurti', slug: 'chikankari-kurti' },
    reviewer: { id: 8, name: 'Asha Rao', email: 'asha@example.com' },
    ...over,
  }
}

describe('Reviews moderation', () => {
  it('opens on the pending queue and shows the review with its product and reviewer', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/reviews`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([review()]))
      }),
    )
    renderApp('/reviews')
    const card = await screen.findByRole('article', { name: 'Review of Chikankari Kurti by Asha Rao' })
    expect(queries[0]).toBe('?status=PENDING&page=0&size=20')
    expect(within(card).getByRole('img', { name: 'Rated 4 out of 5' })).toBeInTheDocument()
    expect(within(card).getByText('Great fabric')).toBeInTheDocument()
    expect(within(card).getByText('Verified purchase')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Chikankari Kurti' })).toHaveAttribute('href', '/products/12')
    expect(within(card).getByRole('button', { name: /^Approve/ })).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: /^Reject/ })).toBeInTheDocument()
  })

  it('changes the status filter', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/reviews`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page([review()]))
      }),
    )
    renderApp('/reviews')
    await screen.findByText('Great fabric')
    await userEvent.selectOptions(screen.getByLabelText('Show'), 'APPROVED')
    await waitFor(() => expect(queries.at(-1)).toBe('?status=APPROVED&page=0&size=20'))
    await userEvent.selectOptions(screen.getByLabelText('Show'), '')
    await waitFor(() => expect(queries.at(-1)).toBe('?page=0&size=20'))
  })

  it('approves a review, sends only APPROVED and refreshes the queue', async () => {
    let approved = false
    const bodies: unknown[] = []
    server.use(
      http.get(`${API}/admin/reviews`, () => ok(page(approved ? [] : [review()]))),
      http.patch(`${API}/admin/reviews/5`, async ({ request }) => {
        bodies.push(await request.json())
        approved = true
        return ok(review({ status: 'APPROVED' }))
      }),
    )
    renderApp('/reviews')
    await userEvent.click(await screen.findByRole('button', { name: 'Approve review by Asha Rao' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'APPROVED' }]))
    expect(await screen.findByText('Review approved. It is now public.')).toBeInTheDocument()
    expect(await screen.findByText('Nothing waiting for review')).toBeInTheDocument()
  })

  it('rejects a review', async () => {
    const bodies: unknown[] = []
    server.use(
      http.get(`${API}/admin/reviews`, () => ok(page([review()]))),
      http.patch(`${API}/admin/reviews/5`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(review({ status: 'REJECTED' }))
      }),
    )
    renderApp('/reviews')
    await userEvent.click(await screen.findByRole('button', { name: 'Reject review by Asha Rao' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'REJECTED' }]))
    expect(await screen.findByText(/Review rejected/)).toBeInTheDocument()
  })

  it('does not offer a change to the status the review already has', async () => {
    server.use(http.get(`${API}/admin/reviews`, () => ok(page([review({ status: 'APPROVED' })]))))
    renderApp('/reviews')
    await screen.findByText('Great fabric')
    expect(screen.queryByRole('button', { name: /^Approve/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Reject/ })).toBeInTheDocument()
  })

  it('deletes after confirmation', async () => {
    let deleted = 0
    server.use(
      http.get(`${API}/admin/reviews`, () => ok(page(deleted ? [] : [review()]))),
      http.delete(`${API}/admin/reviews/5`, () => {
        deleted++
        return ok(null)
      }),
    )
    renderApp('/reviews')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete review by Asha Rao' }))
    await u.click(within(screen.getByRole('dialog', { name: 'Delete review?' })).getByRole('button', { name: 'Delete review' }))
    await waitFor(() => expect(deleted).toBe(1))
    expect(await screen.findByText('Review deleted.')).toBeInTheDocument()
  })

  it('shows the error when moderation fails', async () => {
    server.use(
      http.get(`${API}/admin/reviews`, () => ok(page([review()]))),
      http.patch(`${API}/admin/reviews/5`, () => fail(404, 'REVIEW_NOT_FOUND', 'Review not found.')),
    )
    renderApp('/reviews')
    await userEvent.click(await screen.findByRole('button', { name: 'Approve review by Asha Rao' }))
    expect(await screen.findByText('Review not found.')).toBeInTheDocument()
  })

  it('shows an error banner with retry when the queue cannot be loaded', async () => {
    server.use(http.get(`${API}/admin/reviews`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp('/reviews')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

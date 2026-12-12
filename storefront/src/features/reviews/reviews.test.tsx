import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { ORDER_NUMBER, orderDetail, trackingOf } from '../../test/accountFixtures'
import { API, fail, ok } from '../../test/fixtures'
import { server } from '../../test/server'
import { renderApp } from '../../test/utils'
import { reviewSchema, toReviewBody } from './reviewSchema'

const REVIEW_URL = `/account/orders/${ORDER_NUMBER}/review/611`

function serveDelivered() {
  server.use(http.get(`${API}/orders/${ORDER_NUMBER}`, () => ok(orderDetail({ status: 'DELIVERED', canCancel: false, deliveredAt: '2026-11-23T10:00:00.000Z' }))))
}

describe('review schema', () => {
  it('needs a rating of 1 to 5 and limits the title and the body', () => {
    expect(reviewSchema.safeParse({ rating: 5, title: '', body: '' }).success).toBe(true)
    expect(reviewSchema.safeParse({ rating: 0, title: '', body: '' }).success).toBe(false)
    expect(reviewSchema.safeParse({ rating: 6, title: '', body: '' }).success).toBe(false)
    expect(reviewSchema.safeParse({ rating: 4, title: 'x'.repeat(151), body: '' }).success).toBe(false)
    expect(reviewSchema.safeParse({ rating: 4, title: '', body: 'x'.repeat(2001) }).success).toBe(false)
  })

  it('omits an empty title and body from the request', () => {
    expect(toReviewBody({ rating: 4, title: '  ', body: '' })).toEqual({ rating: 4, title: undefined, body: undefined })
    expect(toReviewBody({ rating: 5, title: ' Lovely ', body: ' Great fit ' })).toEqual({ rating: 5, title: 'Lovely', body: 'Great fit' })
  })
})

describe('write a review', () => {
  it('asks for a rating before sending anything', async () => {
    serveDelivered()
    let called = false
    server.use(http.post(`${API}/products/11/reviews`, () => ((called = true), ok({}, 201))))
    renderApp(REVIEW_URL, 'CUSTOMER')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Submit review' }))
    expect(await screen.findByText('Choose a rating from 1 to 5 stars')).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('lets the keyboard choose the rating (radio group)', async () => {
    serveDelivered()
    renderApp(REVIEW_URL, 'CUSTOMER')
    const u = userEvent.setup()
    const one = await screen.findByRole('radio', { name: '1 star' })
    one.focus()
    await u.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('radio', { name: '3 stars' })).toBeChecked()
  })

  it('sends the review to the product of the order line and explains it needs approval', async () => {
    serveDelivered()
    let body: unknown
    server.use(
      http.post(`${API}/products/11/reviews`, async ({ request }) => {
        body = await request.json()
        return ok({ id: 3, rating: 5, title: 'Lovely', body: 'Great fabric', reviewerName: 'Asha V.', verifiedPurchase: true, status: 'PENDING', createdAt: '2026-11-25T10:00:00Z' }, 201)
      }),
    )
    const { store } = renderApp(REVIEW_URL, 'CUSTOMER')
    const u = userEvent.setup()
    expect(await screen.findByText('Block Print Kurti 1')).toBeInTheDocument()
    await u.click(screen.getByRole('radio', { name: '5 stars' }))
    await u.type(screen.getByLabelText('Title (optional)'), 'Lovely')
    await u.type(screen.getByLabelText('Your review (optional)'), 'Great fabric')
    await u.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByText(/It will appear on the product page once our team has approved it/)).toBeInTheDocument()
    expect(body).toEqual({ rating: 5, title: 'Lovely', body: 'Great fabric' })
    expect(store.getState().reviews.reviewedProductIds).toEqual([11])
    expect(screen.getByRole('link', { name: 'View product' })).toHaveAttribute('href', '/product/block-print-kurti-1')
  })

  it('tells the customer when the product was already reviewed (409 REVIEW_ALREADY_EXISTS)', async () => {
    serveDelivered()
    server.use(http.post(`${API}/products/11/reviews`, () => fail(409, 'REVIEW_ALREADY_EXISTS', 'You have already reviewed this product')))
    const { store } = renderApp(REVIEW_URL, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: '4 stars' }))
    await u.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByText(/You have already reviewed this product/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
    expect(store.getState().reviews.reviewedProductIds).toContain(11)
  })

  it('shows NOT_VERIFIED_PURCHASER and generic failures in a banner and keeps the form', async () => {
    serveDelivered()
    server.use(http.post(`${API}/products/11/reviews`, () => fail(422, 'NOT_VERIFIED_PURCHASER', 'Only verified purchasers can review')))
    renderApp(REVIEW_URL, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: '4 stars' }))
    await u.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only customers with a delivered order of this piece can review it.')

    server.use(http.post(`${API}/products/11/reviews`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    await u.click(screen.getByRole('button', { name: 'Submit review' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on the server.'))
    expect(screen.getByRole('button', { name: 'Submit review' })).toBeEnabled()
  })

  it('maps field errors from the server to the field', async () => {
    serveDelivered()
    server.use(http.post(`${API}/products/11/reviews`, () => fail(400, 'VALIDATION_FAILED', 'Validation failed', [{ field: 'title', message: 'must be at most 150 characters' }])))
    renderApp(REVIEW_URL, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('radio', { name: '4 stars' }))
    await u.type(screen.getByLabelText('Title (optional)'), 'Fine')
    await u.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByText('must be at most 150 characters')).toBeInTheDocument()
  })

  it('does not offer the form before delivery, nor for an item that is not in the order', async () => {
    server.use(http.get(`${API}/orders/${ORDER_NUMBER}`, () => ok(orderDetail({ status: 'SHIPPED', canCancel: false }))))
    renderApp(REVIEW_URL, 'CUSTOMER')
    expect(await screen.findByText('You can review this piece once your order is delivered')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
  })

  it('shows not-found for an unknown item', async () => {
    serveDelivered()
    renderApp(`/account/orders/${ORDER_NUMBER}/review/999`, 'CUSTOMER')
    expect(await screen.findByRole('heading', { name: 'We could not find that item' })).toBeInTheDocument()
  })
})

describe('review flow from the order page', () => {
  it('replaces "Write a review" with "Review submitted" after reviewing', async () => {
    server.use(
      http.get(`${API}/orders/${ORDER_NUMBER}`, () => ok(orderDetail({ status: 'DELIVERED', canCancel: false, deliveredAt: '2026-11-23T10:00:00.000Z' }))),
      http.get(`${API}/orders/${ORDER_NUMBER}/tracking`, () => ok(trackingOf({ status: 'DELIVERED' }))),
      http.post(`${API}/products/11/reviews`, () => ok({ id: 3, rating: 5, reviewerName: 'Asha V.', verifiedPurchase: true, status: 'PENDING', createdAt: '2026-11-25T10:00:00Z' }, 201)),
    )
    renderApp(`/account/orders/${ORDER_NUMBER}`, 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('link', { name: 'Write a review for Block Print Kurti 1' }))
    await u.click(await screen.findByRole('radio', { name: '5 stars' }))
    await u.click(screen.getByRole('button', { name: 'Submit review' }))
    await u.click(await screen.findByRole('link', { name: 'Back to order' }))
    expect(await screen.findByText('Review submitted')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Write a review/ })).not.toBeInTheDocument()
  })
})

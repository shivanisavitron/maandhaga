import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'
import type { Testimonial } from './api'
import { emptyTestimonial, toRequest, validateTestimonial } from './logic'

function t(over: Partial<Testimonial> & Pick<Testimonial, 'id' | 'customerName'>): Testimonial {
  return { quote: 'Lovely fabric and fit.', rating: 5, sortOrder: over.id, active: true, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', ...over }
}

const list = [t({ id: 1, customerName: 'Meera K.', location: 'Pune' }), t({ id: 2, customerName: 'Asha R.', rating: 4, active: false })]

describe('testimonial logic', () => {
  it('validates required fields, rating and lengths', () => {
    const e = validateTestimonial({ ...emptyTestimonial, rating: '9', quote: 'x'.repeat(1001) })
    expect(e.customerName).toBe('Name is required')
    expect(e.rating).toBe('Choose a rating from 1 to 5')
    expect(e.quote).toBe('At most 1000 characters')
    expect(validateTestimonial({ ...emptyTestimonial, customerName: 'A', quote: 'Nice' })).toEqual({})
  })
  it('builds the request', () => {
    expect(toRequest({ customerName: ' A ', location: '', quote: ' Nice ', rating: '4', avatarUrl: '', active: false })).toEqual({
      customerName: 'A',
      location: null,
      quote: 'Nice',
      rating: 4,
      avatarUrl: null,
      sortOrder: null,
      active: false,
    })
  })
})

describe('Testimonials page', () => {
  it('lists testimonials with rating and state, and has an empty state', async () => {
    server.use(http.get(`${API}/admin/cms/testimonials`, () => ok(list)))
    renderApp('/testimonials', 'SUPER_ADMIN')
    expect(await screen.findByText('Meera K.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '4 out of 5 stars' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Active: Asha R.' })).not.toBeChecked()
  })

  it('shows the empty state', async () => {
    server.use(http.get(`${API}/admin/cms/testimonials`, () => ok([])))
    renderApp('/testimonials', 'SUPER_ADMIN')
    expect(await screen.findByText('No testimonials yet')).toBeInTheDocument()
  })

  it('creates a testimonial after inline validation', async () => {
    let body: unknown
    server.use(
      http.get(`${API}/admin/cms/testimonials`, () => ok(list)),
      http.post(`${API}/admin/cms/testimonials`, async ({ request }) => {
        body = await request.json()
        return ok(t({ id: 3, customerName: 'Zoya' }), 201)
      }),
    )
    renderApp('/testimonials', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click((await screen.findAllByRole('button', { name: 'Add testimonial' }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Add testimonial' })
    await u.click(within(dialog).getByRole('button', { name: 'Add testimonial' }))
    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument()
    expect(within(dialog).getByText('The quote is required')).toBeInTheDocument()
    await u.type(within(dialog).getByLabelText(/^Customer name/), 'Zoya')
    await u.type(within(dialog).getByLabelText(/^Quote/), 'Beautiful')
    await u.selectOptions(within(dialog).getByLabelText(/^Rating/), '3')
    await u.click(within(dialog).getByRole('button', { name: 'Add testimonial' }))
    await waitFor(() => expect(body).toEqual({ customerName: 'Zoya', location: null, quote: 'Beautiful', rating: 3, avatarUrl: null, sortOrder: null, active: true }))
    expect(await screen.findByText('Testimonial added.')).toBeInTheDocument()
  })

  it('reorders the full list', async () => {
    let body: unknown
    server.use(
      http.get(`${API}/admin/cms/testimonials`, () => ok(list)),
      http.put(`${API}/admin/cms/testimonials/reorder`, async ({ request }) => {
        body = await request.json()
        return ok([list[1], list[0]])
      }),
    )
    renderApp('/testimonials', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move down Meera K.' }))
    await waitFor(() => expect(body).toEqual({ ids: [2, 1] }))
  })

  it('toggles active and deletes after confirmation', async () => {
    let put: Record<string, unknown> = {}
    let deleted = false
    server.use(
      http.get(`${API}/admin/cms/testimonials`, () => ok(deleted ? [list[1]] : list)),
      http.put(`${API}/admin/cms/testimonials/2`, async ({ request }) => {
        put = (await request.json()) as Record<string, unknown>
        return ok({ ...list[1], active: true })
      }),
      http.delete(`${API}/admin/cms/testimonials/1`, () => ((deleted = true), ok(null))),
    )
    renderApp('/testimonials', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('switch', { name: 'Active: Asha R.' }))
    await waitFor(() => expect(put).toMatchObject({ customerName: 'Asha R.', rating: 4, active: true, sortOrder: null }))
    await u.click(screen.getByRole('button', { name: 'Delete Meera K.' }))
    await u.click(within(screen.getByRole('dialog', { name: 'Delete testimonial?' })).getByRole('button', { name: 'Delete testimonial' }))
    await waitFor(() => expect(screen.queryByText('Meera K.')).not.toBeInTheDocument())
  })

  it('shows a server error banner on a failed save', async () => {
    server.use(
      http.get(`${API}/admin/cms/testimonials`, () => ok(list)),
      http.put(`${API}/admin/cms/testimonials/1`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')),
    )
    renderApp('/testimonials', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit Meera K.' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit testimonial' })
    await u.click(within(dialog).getByRole('button', { name: 'Save testimonial' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
  })
})

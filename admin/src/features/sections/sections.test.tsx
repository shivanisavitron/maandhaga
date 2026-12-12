import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'
import { hasLimit, limitError, requestFrom, type Section } from './api'

function section(over: Partial<Section> & Pick<Section, 'id' | 'sectionKey'>): Section {
  return { title: over.sectionKey, sortOrder: over.id * 10, visible: true, updatedAt: '2026-11-01T00:00:00Z', ...over }
}

const sections: Section[] = [
  section({ id: 1, sectionKey: 'categories', title: 'Shop by Category', subtitle: 'Find your style', config: { limit: 8, layout: 'grid' } }),
  section({ id: 2, sectionKey: 'new_arrivals', title: 'New Arrivals', config: { limit: 8 } }),
  section({ id: 3, sectionKey: 'newsletter', title: 'Join us', visible: false, config: {} }),
]

describe('section logic', () => {
  it('validates the limit and keeps other config keys', () => {
    expect(limitError('0')).not.toBeNull()
    expect(limitError('25')).not.toBeNull()
    expect(limitError('1.5')).not.toBeNull()
    expect(limitError('')).not.toBeNull()
    expect(limitError('24')).toBeNull()
    expect(hasLimit(sections[0])).toBe(true)
    expect(hasLimit(sections[2])).toBe(false)
    expect(requestFrom(sections[0], { visible: false })).toEqual({ title: 'Shop by Category', subtitle: 'Find your style', visible: false, sortOrder: null, config: { limit: 8, layout: 'grid' } })
  })
})

describe('Homepage sections page', () => {
  it('lists the fixed sections in order, with visibility and limit', async () => {
    server.use(http.get(`${API}/admin/cms/sections`, () => ok(sections)))
    renderApp('/sections', 'SUPER_ADMIN')
    expect(await screen.findByText('Shop by Category')).toBeInTheDocument()
    expect(screen.getAllByText('Shows 8 items')).toHaveLength(2)
    expect(screen.getByRole('switch', { name: 'Visible: Newsletter' })).not.toBeChecked()
    expect(screen.queryByRole('button', { name: /^Add/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
  })

  it('toggles visibility by saving the whole section and keeping its config', async () => {
    let body: unknown
    server.use(
      http.get(`${API}/admin/cms/sections`, () => ok(sections)),
      http.put(`${API}/admin/cms/sections/1`, async ({ request }) => {
        body = await request.json()
        return ok({ ...sections[0], visible: false })
      }),
    )
    renderApp('/sections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('switch', { name: 'Visible: Shop by category' }))
    await waitFor(() => expect(body).toEqual({ title: 'Shop by Category', subtitle: 'Find your style', visible: false, sortOrder: null, config: { limit: 8, layout: 'grid' } }))
    expect(await screen.findByText('Shop by category is hidden.')).toBeInTheDocument()
  })

  it('reorders with every section id exactly once', async () => {
    let body: unknown
    server.use(
      http.get(`${API}/admin/cms/sections`, () => ok(sections)),
      http.put(`${API}/admin/cms/sections/reorder`, async ({ request }) => {
        body = await request.json()
        return ok([sections[1], sections[0], sections[2]])
      }),
    )
    renderApp('/sections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move down Shop by category' }))
    await waitFor(() => expect(body).toEqual({ ids: [2, 1, 3] }))
    expect(await screen.findByText('Order saved.')).toBeInTheDocument()
  })

  it('edits title, subtitle and limit, rejecting an out-of-range limit before the request', async () => {
    let body: Record<string, unknown> = {}
    server.use(
      http.get(`${API}/admin/cms/sections`, () => ok(sections)),
      http.put(`${API}/admin/cms/sections/2`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok({ ...sections[1], title: 'Just In', config: { limit: 12 } })
      }),
    )
    renderApp('/sections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit New arrivals' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit New arrivals' })
    const title = within(dialog).getByLabelText('Title')
    await u.clear(title)
    await u.type(title, 'Just In')
    const limit = within(dialog).getByLabelText('Items to show')
    await u.clear(limit)
    await u.type(limit, '40')
    await u.click(within(dialog).getByRole('button', { name: 'Save section' }))
    expect(await within(dialog).findByText('Enter a whole number from 1 to 24')).toBeInTheDocument()
    expect(body).toEqual({})
    await u.clear(limit)
    await u.type(limit, '12')
    await u.click(within(dialog).getByRole('button', { name: 'Save section' }))
    await waitFor(() => expect(body).toMatchObject({ title: 'Just In', visible: true, config: { limit: 12 } }))
    expect(await screen.findByText('Section saved.')).toBeInTheDocument()
    expect(await screen.findByText('Just In')).toBeInTheDocument()
  })

  it('hides the limit field for a section without one', async () => {
    server.use(http.get(`${API}/admin/cms/sections`, () => ok(sections)))
    renderApp('/sections', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit Newsletter' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByLabelText('Items to show')).not.toBeInTheDocument()
  })

  it('shows an error banner with retry', async () => {
    server.use(http.get(`${API}/admin/cms/sections`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp('/sections', 'SUPER_ADMIN')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

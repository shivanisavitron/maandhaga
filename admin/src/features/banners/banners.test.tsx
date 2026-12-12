import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { asset } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import type { Banner } from './api'
import { emptyForm, scheduleText, toRequest, validateBanner } from './logic'

function banner(over: Partial<Banner> = {}): Banner {
  return {
    id: 1,
    placement: 'HERO',
    title: 'Elegance Woven in Tradition.',
    subtitle: 'Discover timeless Indian ethnic wear.',
    cta1Label: 'Shop Now',
    cta1Url: '/shop',
    imageUrl: '/placeholders/hero-1.svg',
    textPosition: 'LEFT',
    sortOrder: 0,
    active: true,
    live: true,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    ...over,
  }
}

const list = [banner(), banner({ id: 2, title: 'Festive Edit', sortOrder: 1, active: false, live: false })]

describe('banner logic', () => {
  it('requires a desktop image and checks URLs, lengths and schedule order', () => {
    const f = { ...emptyForm('HERO'), cta1Url: 'javascript:alert(1)', imageUrl: '' }
    const e = validateBanner(f)
    expect(e.imageUrl).toBe('Choose a desktop image')
    expect(e.cta1Url).toMatch(/site path/)
    const ok2 = { ...emptyForm('HERO'), imageUrl: '/media/a.png', startsAt: '2026-11-20T10:00', endsAt: '2026-11-19T10:00' }
    expect(validateBanner(ok2).endsAt).toBe('The end must be after the start')
    expect(validateBanner({ ...ok2, endsAt: '2026-11-21T10:00' })).toEqual({})
  })

  it('turns the form into the API request (blank = null, schedule = ISO, sortOrder left to the server)', () => {
    const r = toRequest({ ...emptyForm('FESTIVE'), imageUrl: ' /media/a.png ', title: ' Hi ', startsAt: '2026-11-20T10:00' })
    expect(r).toMatchObject({ placement: 'FESTIVE', title: 'Hi', subtitle: null, imageUrl: '/media/a.png', mobileImageUrl: null, sortOrder: null, active: true, endsAt: null })
    expect(r.startsAt).toMatch(/^2026-11-20T\d\d:\d\d:00\.000Z$/)
  })

  it('describes the schedule', () => {
    const f = (iso: string) => `<${iso}>`
    expect(scheduleText({}, f)).toBe('Always')
    expect(scheduleText({ startsAt: 'a' }, f)).toBe('From <a>')
    expect(scheduleText({ endsAt: 'b' }, f)).toBe('Until <b>')
    expect(scheduleText({ startsAt: 'a', endsAt: 'b' }, f)).toBe('<a> to <b>')
  })
})

describe('Banners page', () => {
  it('lists the banners of the HERO placement with their status', async () => {
    let placement: string | null = null
    server.use(
      http.get(`${API}/admin/cms/banners`, ({ request }) => {
        placement = new URL(request.url).searchParams.get('placement')
        return ok(list)
      }),
    )
    renderApp('/banners', 'SUPER_ADMIN')
    expect(await screen.findByText('Elegance Woven in Tradition.')).toBeInTheDocument()
    expect(placement).toBe('HERO')
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect(screen.getByText('Inactive')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Active: Festive Edit' })).not.toBeChecked()
  })

  it('shows an empty state for a placement without banners and switches tabs', async () => {
    server.use(http.get(`${API}/admin/cms/banners`, ({ request }) => ok(new URL(request.url).searchParams.get('placement') === 'HERO' ? list : [])))
    renderApp('/banners', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await screen.findByText('Festive Edit')
    await u.click(screen.getByRole('tab', { name: 'Promo' }))
    expect(await screen.findByText('No promo banners yet')).toBeInTheDocument()
  })

  it('reorders with the full id list of the placement', async () => {
    let body: unknown
    server.use(
      http.get(`${API}/admin/cms/banners`, () => ok(list)),
      http.put(`${API}/admin/cms/banners/reorder`, async ({ request }) => {
        body = await request.json()
        return ok([list[1], list[0]])
      }),
    )
    renderApp('/banners', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move down Elegance Woven in Tradition.' }))
    await waitFor(() => expect(body).toEqual({ placement: 'HERO', ids: [2, 1] }))
    const items = () => within(screen.getByRole('list', { name: 'Hero banners in display order' })).getAllByRole('listitem')
    await waitFor(() => expect(within(items()[0]).getByText('Festive Edit')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Move up Festive Edit' })).toBeDisabled()
  })

  it('toggles active by saving the whole banner', async () => {
    let body: Record<string, unknown> = {}
    server.use(
      http.get(`${API}/admin/cms/banners`, () => ok(list)),
      http.put(`${API}/admin/cms/banners/2`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok(banner({ id: 2, title: 'Festive Edit', active: true, live: true }))
      }),
    )
    renderApp('/banners', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('switch', { name: 'Active: Festive Edit' }))
    await waitFor(() => expect(body).toMatchObject({ placement: 'HERO', title: 'Festive Edit', imageUrl: '/placeholders/hero-1.svg', active: true }))
    expect(await screen.findByText('Festive Edit is active.')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Active: Festive Edit' })).toBeChecked()
  })

  it('creates a banner: image from the media library, validation first, then the POST', async () => {
    let body: Record<string, unknown> = {}
    let reloads = 0
    server.use(
      http.get(`${API}/admin/cms/banners`, () => (reloads++, ok(reloads > 1 ? [...list, banner({ id: 3, title: 'New hero' })] : list))),
      http.get(`${API}/admin/media`, () => ok(page([asset()]))),
      http.post(`${API}/admin/cms/banners`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok(banner({ id: 3, title: 'New hero' }), 201)
      }),
    )
    renderApp('/banners', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click((await screen.findAllByRole('button', { name: 'Add banner' }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Add banner' })
    await u.click(within(dialog).getByRole('button', { name: 'Add banner' }))
    expect(await within(dialog).findByText('Choose a desktop image')).toBeInTheDocument()
    await u.type(within(dialog).getByLabelText('Title'), 'New hero')
    await u.type(within(dialog).getByLabelText('Button 1 link'), '/shop')
    await u.click(within(dialog).getByRole('button', { name: 'Choose Desktop image' }))
    const picker = await screen.findByRole('dialog', { name: 'Choose desktop image' })
    await u.click(await within(picker).findByRole('button', { name: 'Select lib.png' }))
    await u.click(within(dialog).getByRole('button', { name: 'Add banner' }))
    await waitFor(() => expect(body).toMatchObject({ placement: 'HERO', title: 'New hero', cta1Url: '/shop', imageUrl: '/media/library/ab12.png', active: true, sortOrder: null, startsAt: null, endsAt: null }))
    expect(await screen.findByText('Banner added.')).toBeInTheDocument()
    expect(await screen.findByText('New hero')).toBeInTheDocument()
  })

  it('shows the API field error on the matching field', async () => {
    server.use(
      http.get(`${API}/admin/cms/banners`, () => ok(list)),
      http.put(`${API}/admin/cms/banners/1`, () => fail(400, 'VALIDATION_FAILED', 'Invalid', [{ field: 'cta1Url', message: 'Must be a site path starting with /, an https URL, mailto: or tel:' }])),
    )
    renderApp('/banners', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit Elegance Woven in Tradition.' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit banner' })
    expect(within(dialog).getByLabelText('Title')).toHaveValue('Elegance Woven in Tradition.')
    await u.click(within(dialog).getByRole('button', { name: 'Save banner' }))
    expect(await within(dialog).findByText(/Must be a site path/)).toBeInTheDocument()
  })

  it('confirms before deleting and reloads', async () => {
    let deleted = false
    server.use(
      http.get(`${API}/admin/cms/banners`, () => ok(deleted ? [list[1]] : list)),
      http.delete(`${API}/admin/cms/banners/1`, () => ((deleted = true), ok(null))),
    )
    renderApp('/banners', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete Elegance Woven in Tradition.' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete banner?' })
    await u.click(within(dialog).getByRole('button', { name: 'Delete banner' }))
    await waitFor(() => expect(screen.queryByText('Elegance Woven in Tradition.')).not.toBeInTheDocument())
    expect(screen.getByText('Banner deleted.')).toBeInTheDocument()
  })
})

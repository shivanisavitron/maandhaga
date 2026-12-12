import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, ok, renderApp } from '../../test/utils'
import { validateMenuItem, type MenuItem } from './api'

function m(over: Partial<MenuItem> & Pick<MenuItem, 'id' | 'label'>): MenuItem {
  return { menu: 'HEADER', url: '/shop', sortOrder: over.id, active: true, openInNewTab: false, updatedAt: '2026-11-01T00:00:00Z', ...over }
}

const header = [m({ id: 1, label: 'Shop' }), m({ id: 2, label: 'About', url: '/pages/about', active: false }), m({ id: 3, label: 'Blog', url: 'https://blog.example.com', openInNewTab: true })]

function useMenus() {
  server.use(
    http.get(`${API}/admin/cms/menus`, ({ request }) => {
      const menu = new URL(request.url).searchParams.get('menu')
      return ok(menu === 'HEADER' ? header : [])
    }),
  )
}

describe('menu logic', () => {
  it('requires a label and a valid link', () => {
    expect(validateMenuItem({ label: '', url: '', active: true, openInNewTab: false })).toEqual({ label: 'Label is required', url: 'Link is required' })
    expect(validateMenuItem({ label: 'X', url: 'javascript:alert(1)', active: true, openInNewTab: false }).url).toMatch(/site path/)
    expect(validateMenuItem({ label: 'X', url: 'tel:+911234567890', active: true, openInNewTab: false })).toEqual({})
  })
})

describe('Menus page', () => {
  it('lists the header menu with new-tab and hidden markers, and switches groups', async () => {
    useMenus()
    renderApp('/menus', 'SUPER_ADMIN')
    expect(await screen.findByText('Shop')).toBeInTheDocument()
    expect(screen.getByText('Opens in a new tab')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Active: About' })).not.toBeChecked()
    const u = userEvent.setup()
    await u.click(screen.getByRole('tab', { name: 'Footer: Help' }))
    expect(await screen.findByText('This menu is empty')).toBeInTheDocument()
  })

  it('reorders with the menu name and the complete id list', async () => {
    let body: unknown
    useMenus()
    server.use(
      http.put(`${API}/admin/cms/menus/reorder`, async ({ request }) => {
        body = await request.json()
        return ok([header[1], header[0], header[2]])
      }),
    )
    renderApp('/menus', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Move down Shop' }))
    await waitFor(() => expect(body).toEqual({ menu: 'HEADER', ids: [2, 1, 3] }))
  })

  it('adds an item to the selected menu after validation', async () => {
    let body: unknown
    useMenus()
    server.use(
      http.post(`${API}/admin/cms/menus`, async ({ request }) => {
        body = await request.json()
        return ok(m({ id: 9, label: 'Sale', url: '/sale' }), 201)
      }),
    )
    renderApp('/menus', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click((await screen.findAllByRole('button', { name: 'Add item' }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Add menu item' })
    await u.click(within(dialog).getByRole('button', { name: 'Add item' }))
    expect(await within(dialog).findByText('Label is required')).toBeInTheDocument()
    await u.type(within(dialog).getByLabelText(/^Label/), 'Sale')
    await u.type(within(dialog).getByLabelText(/^Link/), 'javascript:alert(1)')
    await u.click(within(dialog).getByRole('button', { name: 'Add item' }))
    expect(await within(dialog).findByText(/site path/)).toBeInTheDocument()
    await u.clear(within(dialog).getByLabelText(/^Link/))
    await u.type(within(dialog).getByLabelText(/^Link/), '/sale')
    await u.click(within(dialog).getByLabelText('Open in a new tab'))
    await u.click(within(dialog).getByRole('button', { name: 'Add item' }))
    await waitFor(() => expect(body).toEqual({ menu: 'HEADER', label: 'Sale', url: '/sale', sortOrder: null, active: true, openInNewTab: true }))
  })

  it('toggles active with the full item and deletes after confirmation', async () => {
    let put: unknown
    let deleted = false
    server.use(
      http.get(`${API}/admin/cms/menus`, () => ok(deleted ? header.slice(1) : header)),
      http.put(`${API}/admin/cms/menus/2`, async ({ request }) => {
        put = await request.json()
        return ok({ ...header[1], active: true })
      }),
      http.delete(`${API}/admin/cms/menus/1`, () => ((deleted = true), ok(null))),
    )
    renderApp('/menus', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('switch', { name: 'Active: About' }))
    await waitFor(() => expect(put).toEqual({ menu: 'HEADER', label: 'About', url: '/pages/about', sortOrder: null, active: true, openInNewTab: false }))
    await u.click(screen.getByRole('button', { name: 'Delete Shop' }))
    await u.click(within(screen.getByRole('dialog', { name: 'Delete menu item?' })).getByRole('button', { name: 'Delete item' }))
    await waitFor(() => expect(screen.queryByText('Shop')).not.toBeInTheDocument())
  })
})

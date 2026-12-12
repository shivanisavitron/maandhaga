import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'
import { changedPayload, editableGroups, validateSetting } from './logic'
import { moveItem } from './shared/order'
import { isoToLocalInput, linkUrlError, localInputToIso, mediaUrlError } from './shared/validators'
import type { SettingItem, SettingsView } from './types'

function setting(over: Partial<SettingItem> & Pick<SettingItem, 'key' | 'label' | 'type'>): SettingItem {
  return { value: '', publicValue: true, ...over }
}

function view(): SettingsView {
  return {
    groups: [
      {
        group: 'shipping',
        label: 'Shipping',
        settings: [
          setting({ key: 'shipping.freeThreshold', label: 'Free shipping above (INR)', type: 'NUMBER', value: 1999, min: 0, max: 1000000 }),
          setting({ key: 'shipping.flatRate', label: 'Flat shipping rate (INR)', type: 'NUMBER', value: 99, min: 0, max: 100000 }),
        ],
      },
      {
        group: 'cod',
        label: 'Cash on delivery',
        settings: [setting({ key: 'cod.enabled', label: 'Cash on delivery enabled', type: 'BOOLEAN', value: true })],
      },
      {
        group: 'payments',
        label: 'Payments',
        settings: [setting({ key: 'payments.online.enabled', label: 'Online payments enabled', type: 'BOOLEAN', value: false })],
      },
      {
        group: 'returns',
        label: 'Returns',
        settings: [setting({ key: 'returns.windowDays', label: 'Return window (days)', type: 'INTEGER', value: 7, min: 0, max: 365 })],
      },
      {
        group: 'cancellation',
        label: 'Cancellation',
        settings: [
          setting({ key: 'cancellation.customerAllowedUntil', label: 'Customer may cancel up to status', type: 'ENUM', value: 'PROCESSING', options: ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PROCESSING'] }),
        ],
      },
      {
        group: 'theme',
        label: 'Theme',
        settings: [setting({ key: 'theme.colors', label: 'Theme colours', type: 'JSON', value: { white: '#FFFFFF' } })],
      },
      {
        group: 'contact',
        label: 'Contact',
        settings: [setting({ key: 'contact.email', label: 'Contact e-mail', type: 'EMAIL', value: 'care@maandhaga.example', maxLength: 190 })],
      },
      {
        group: 'social',
        label: 'Social links',
        settings: [setting({ key: 'social.instagram', label: 'Instagram URL', type: 'SOCIAL_URL', value: '', maxLength: 500 })],
      },
    ],
  }
}

describe('settings logic', () => {
  const num = setting({ key: 'cod.fee', label: 'Fee', type: 'NUMBER', value: 49, min: 0, max: 100 })
  it('validates numbers against type, range and decimals', () => {
    expect(validateSetting(num, '')).toBe('Enter a number')
    expect(validateSetting(num, 'abc')).toBe('Must be a number')
    expect(validateSetting(num, '101')).toBe('Must be at most 100')
    expect(validateSetting(num, '-1')).toBe('Must be at least 0')
    expect(validateSetting(num, '10.123')).toMatch(/2 decimal/)
    expect(validateSetting(num, '10.5')).toBeNull()
    const int = setting({ key: 'returns.windowDays', label: 'Days', type: 'INTEGER', value: 7, min: 0, max: 365 })
    expect(validateSetting(int, '7.5')).toBe('Must be a whole number')
  })

  it('validates e-mail, links, social URLs and lengths', () => {
    expect(validateSetting(setting({ key: 'contact.email', label: 'E', type: 'EMAIL', value: 'a@b.co' }), 'nope')).toBe('Must be a valid e-mail address')
    expect(validateSetting(setting({ key: 'announcement.link', label: 'L', type: 'LINK_URL', value: '/shop' }), 'javascript:alert(1)')).toMatch(/site path/)
    expect(validateSetting(setting({ key: 'announcement.link', label: 'L', type: 'LINK_URL', value: '/shop' }), '/sale')).toBeNull()
    expect(validateSetting(setting({ key: 'social.instagram', label: 'I', type: 'SOCIAL_URL', value: '' }), 'http://insta.test')).toBe('Must be an https URL')
    expect(validateSetting(setting({ key: 'social.instagram', label: 'I', type: 'SOCIAL_URL', value: '' }), '')).toBeNull()
    expect(validateSetting(setting({ key: 'brand.name', label: 'B', type: 'TEXT', value: 'x', maxLength: 5 }), 'toolong')).toBe('Must be at most 5 characters')
  })

  it('sends only changed editable keys, with numbers as numbers and booleans as booleans', () => {
    const group = view().groups[0]
    expect(changedPayload(group, { 'shipping.freeThreshold': '1999' })).toEqual({})
    expect(changedPayload(group, { 'shipping.freeThreshold': '2500', 'shipping.flatRate': '99' })).toEqual({ 'shipping.freeThreshold': 2500 })
    const cod = view().groups[1]
    expect(changedPayload(cod, { 'cod.enabled': false })).toEqual({ 'cod.enabled': false })
  })

  it('leaves out the theme group and orders nothing else', () => {
    expect(editableGroups(view().groups).map((g) => g.group)).not.toContain('theme')
  })

  it('moves items without mutating the input', () => {
    const a = [1, 2, 3]
    expect(moveItem(a, 0, 1)).toEqual([2, 1, 3])
    expect(moveItem(a, 0, -1)).toEqual([1, 2, 3])
    expect(a).toEqual([1, 2, 3])
  })

  it('mirrors the URL rules and converts schedule values', () => {
    expect(mediaUrlError('/media/a.png')).toBeNull()
    expect(mediaUrlError('/media/../x.png')).not.toBeNull()
    expect(mediaUrlError('http://x.test/a.png')).not.toBeNull()
    expect(linkUrlError('mailto:hi@x.test')).toBeNull()
    expect(linkUrlError('//evil.test')).not.toBeNull()
    expect(localInputToIso('')).toBeNull()
    const iso = '2026-11-20T10:30:00.000Z'
    expect(localInputToIso(isoToLocalInput(iso))).toBe(iso)
  })
})

describe('Settings page', () => {
  it('shows the groups from the API, without the theme group, and keeps online payments read-only', async () => {
    server.use(http.get(`${API}/admin/settings`, () => ok(view())))
    renderApp('/settings', 'SUPER_ADMIN')
    expect(await screen.findByRole('heading', { name: 'Shipping' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Cash on delivery' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Theme' })).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Online payments enabled/)).toBeDisabled()
    expect(screen.getByText(/not connected yet/)).toBeInTheDocument()
    expect(screen.getByLabelText('Free shipping above (INR)')).toHaveValue('1999')
    expect(screen.getByRole('button', { name: 'Save Shipping' })).toBeDisabled()
  })

  it('blocks an invalid save with an inline message and no request', async () => {
    let puts = 0
    server.use(
      http.get(`${API}/admin/settings`, () => ok(view())),
      http.put(`${API}/admin/settings`, () => {
        puts++
        return ok(view())
      }),
    )
    renderApp('/settings', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const field = await screen.findByLabelText('Free shipping above (INR)')
    await u.clear(field)
    await u.click(screen.getByRole('button', { name: 'Save Shipping' }))
    expect(await screen.findByText('Enter a number')).toBeInTheDocument()
    expect(puts).toBe(0)
  })

  it('saves only the changed keys, shows a toast and re-bases the form on the response', async () => {
    let body: unknown
    const updated = view()
    updated.groups[0].settings[0].value = 2500
    server.use(
      http.get(`${API}/admin/settings`, () => ok(view())),
      http.put(`${API}/admin/settings`, async ({ request }) => {
        body = await request.json()
        return ok(updated)
      }),
    )
    renderApp('/settings', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const field = await screen.findByLabelText('Free shipping above (INR)')
    await u.clear(field)
    await u.type(field, '2500')
    await u.click(screen.getByRole('button', { name: 'Save Shipping' }))
    await waitFor(() => expect(body).toEqual({ values: { 'shipping.freeThreshold': 2500 } }))
    expect(await screen.findByText(/Shipping saved/)).toBeInTheDocument()
    expect(screen.getByLabelText('Free shipping above (INR)')).toHaveValue('2500')
    expect(screen.getByRole('button', { name: 'Save Shipping' })).toBeDisabled()
  })

  it('saves a switch as a boolean and a select as text', async () => {
    const bodies: unknown[] = []
    server.use(
      http.get(`${API}/admin/settings`, () => ok(view())),
      http.put(`${API}/admin/settings`, async ({ request }) => {
        bodies.push(await request.json())
        return ok(view())
      }),
    )
    renderApp('/settings', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByLabelText('Cash on delivery enabled'))
    await u.click(screen.getByRole('button', { name: 'Save Cash on delivery' }))
    await u.selectOptions(screen.getByLabelText('Customer may cancel up to status'), 'CONFIRMED')
    await u.click(screen.getByRole('button', { name: 'Save Cancellation' }))
    await waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[0]).toEqual({ values: { 'cod.enabled': false } })
    expect(bodies[1]).toEqual({ values: { 'cancellation.customerAllowedUntil': 'CONFIRMED' } })
  })

  it('puts a server field error on the field named by the setting key', async () => {
    server.use(
      http.get(`${API}/admin/settings`, () => ok(view())),
      http.put(`${API}/admin/settings`, () => fail(400, 'VALIDATION_FAILED', 'Invalid settings', [{ field: 'returns.windowDays', message: 'Must be at most 365' }])),
    )
    renderApp('/settings', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const field = await screen.findByLabelText('Return window (days)')
    await u.clear(field)
    await u.type(field, '30')
    await u.click(screen.getByRole('button', { name: 'Save Returns' }))
    const returns = screen.getByRole('heading', { name: 'Returns' }).closest('section')!
    expect(await within(returns).findByText('Must be at most 365')).toBeInTheDocument()
  })

  it('explains a 403 instead of showing the raw error', async () => {
    server.use(http.get(`${API}/admin/settings`, () => fail(403, 'FORBIDDEN', 'Access denied')))
    renderApp('/settings', 'SUPER_ADMIN')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Only a super admin can change this/)
  })

  it('offers a retry when loading fails', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/settings`, () => {
        calls++
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', 'Boom') : ok(view())
      }),
    )
    renderApp('/settings', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Shipping' })).toBeInTheDocument()
  })
})

describe('super admin only', () => {
  it('shows the 403 page to an ADMIN, fires no API call and hides the nav items', async () => {
    let calls = 0
    server.use(http.get(`${API}/admin/settings`, () => (calls++, ok(view()))))
    renderApp('/settings', 'ADMIN')
    expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument()
    expect(calls).toBe(0)
    for (const name of ['Settings', 'Theme', 'Banners', 'Homepage sections', 'Collections', 'Testimonials', 'Pages', 'Menus', 'Admin users']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    }
  })

  it('guards the other editor routes too', async () => {
    for (const path of ['/theme', '/banners', '/sections', '/collections', '/testimonials', '/pages', '/pages/new', '/menus', '/users']) {
      const { unmount } = renderApp(path, 'ADMIN')
      expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument()
      unmount()
    }
  })

  it('lists the editor screens in the sidebar for a super admin', async () => {
    server.use(http.get(`${API}/admin/settings`, () => ok(view())))
    renderApp('/settings', 'SUPER_ADMIN')
    await screen.findByRole('heading', { name: 'Shipping' })
    for (const name of ['Theme', 'Banners', 'Homepage sections', 'Collections', 'Testimonials', 'Pages', 'Menus', 'Admin users']) {
      expect(screen.getAllByRole('link', { name }).length).toBeGreaterThan(0)
    }
  })
})

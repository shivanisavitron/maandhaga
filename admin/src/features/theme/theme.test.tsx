import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'
import type { ThemeDto } from './api'
import { contrastRatio, draftRatios, isHex, samePalette, type Palette } from './contrast'

const DEFAULTS: Palette = { white: '#FFFFFF', beige: '#F5F0E8', nude: '#D8C3B0', charcoal: '#252525', muted: '#777777' }

const theme: ThemeDto = {
  colors: DEFAULTS,
  contrast: { charcoalOnWhite: 15.45, charcoalOnBeige: 13.7, mutedOnWhite: 4.48, mutedOnBeige: 3.98, minimumRecommended: 4.5, passesAA: true },
}

function useThemeHandlers(overrides: Partial<ThemeDto> = {}) {
  server.use(
    http.get(`${API}/admin/cms/theme`, () => ok({ ...theme, ...overrides })),
    http.get(`${API}/admin/settings`, () =>
      ok({ groups: [{ group: 'theme', label: 'Theme', settings: [{ key: 'theme.colors', label: 'Theme colours', type: 'JSON', value: DEFAULTS, defaultValue: { ...DEFAULTS, nude: '#D1BBA6' }, publicValue: true }] }] }),
    ),
    http.get(`${API}/site/config`, () => ok({ brand: { name: 'Maandhaga Test', tagline: 'Elegance Woven in Tradition.' }, announcement: { enabled: true, text: 'Free shipping' } })),
  )
}

describe('contrast helpers', () => {
  it('matches the ratios the API reports', () => {
    expect(contrastRatio('#252525', '#FFFFFF')).toBeCloseTo(15.33, 1)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 1)
    expect(contrastRatio('#000000', '#FFFFFF')).toBe(21)
    expect(contrastRatio('red', '#FFFFFF')).toBeNaN()
  })
  it('computes the four pairs of a palette and compares palettes case-insensitively', () => {
    const r = draftRatios(DEFAULTS)
    expect(r.charcoalOnBeige).toBeGreaterThan(12)
    expect(r.mutedOnBeige).toBeLessThan(4.5)
    expect(samePalette(DEFAULTS, { ...DEFAULTS, beige: '#f5f0e8' })).toBe(true)
    expect(isHex('#12345')).toBe(false)
  })
})

describe('Theme page', () => {
  it('shows the five colours, the API ratios and warns about every pair below the minimum', async () => {
    useThemeHandlers()
    renderApp('/theme', 'SUPER_ADMIN')
    expect(await screen.findByLabelText('Charcoal')).toHaveValue('#252525')
    expect(screen.getByLabelText('White')).toHaveValue('#FFFFFF')
    const table = screen.getByRole('table', { name: 'Contrast ratios of the text colours' })
    expect(within(table).getByText('15.45')).toBeInTheDocument()
    // mutedOnWhite 4.48 and mutedOnBeige 3.98 are both below 4.5
    expect(within(table).getAllByText(/Below 4.5/)).toHaveLength(2)
    expect(screen.getByTestId('theme-preview')).toBeInTheDocument()
    expect(screen.getByText('Maandhaga Test')).toBeInTheDocument()
  })

  it('repaints the live preview with the draft colours and marks the saved ratios as stale', async () => {
    useThemeHandlers()
    renderApp('/theme', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const hex = await screen.findByLabelText('Charcoal')
    await u.clear(hex)
    await u.type(hex, '#112233')
    expect(screen.getByTestId('preview-button')).toHaveStyle({ backgroundColor: '#112233' })
    expect(screen.getByText(/ratios below are for the saved colours/)).toBeInTheDocument()
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    // the colour picker follows the text field
    expect(screen.getByLabelText('Pick charcoal')).toHaveValue('#112233')
  })

  it('syncs the text field when the colour picker changes', async () => {
    useThemeHandlers()
    renderApp('/theme', 'SUPER_ADMIN')
    const picker = await screen.findByLabelText('Pick beige')
    fireEvent.change(picker, { target: { value: '#eeeeee' } })
    expect(screen.getByLabelText('Beige')).toHaveValue('#EEEEEE')
  })

  it('refuses to save a malformed colour', async () => {
    let puts = 0
    useThemeHandlers()
    server.use(http.put(`${API}/admin/cms/theme`, () => (puts++, ok(theme))))
    renderApp('/theme', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const hex = await screen.findByLabelText('Nude')
    await u.clear(hex)
    await u.type(hex, 'pink')
    expect(await screen.findByText(/#RRGGBB/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save theme' })).toBeDisabled()
    expect(puts).toBe(0)
  })

  it('saves the five tokens, toasts, and shows the ratios the server returns', async () => {
    let body: unknown
    useThemeHandlers()
    server.use(
      http.put(`${API}/admin/cms/theme`, async ({ request }) => {
        body = await request.json()
        return ok({ colors: { ...DEFAULTS, charcoal: '#112233' }, contrast: { ...theme.contrast, charcoalOnWhite: 16.2, passesAA: true } })
      }),
    )
    renderApp('/theme', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const hex = await screen.findByLabelText('Charcoal')
    await u.clear(hex)
    await u.type(hex, '#112233')
    await u.click(screen.getByRole('button', { name: 'Save theme' }))
    await waitFor(() => expect(body).toEqual({ ...DEFAULTS, charcoal: '#112233' }))
    expect(await screen.findByText(/Theme saved/)).toBeInTheDocument()
    expect(screen.getByText('16.20')).toBeInTheDocument()
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument()
  })

  it('resets to the defaults from the settings API (draft only until saved)', async () => {
    useThemeHandlers()
    renderApp('/theme', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const reset = await screen.findByRole('button', { name: 'Reset to defaults' })
    await waitFor(() => expect(reset).toBeEnabled())
    await u.click(reset)
    expect(screen.getByLabelText('Nude')).toHaveValue('#D1BBA6')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(screen.getByLabelText('Nude')).toHaveValue('#D8C3B0')
  })

  it('shows a server hex error next to the token', async () => {
    useThemeHandlers()
    server.use(http.put(`${API}/admin/cms/theme`, () => fail(400, 'VALIDATION_FAILED', 'Invalid', [{ field: 'muted', message: 'Must be a hex colour such as #252525' }])))
    renderApp('/theme', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const hex = await screen.findByLabelText('Muted')
    await u.clear(hex)
    await u.type(hex, '#666666')
    await u.click(screen.getByRole('button', { name: 'Save theme' }))
    expect(await screen.findByText('Must be a hex colour such as #252525')).toBeInTheDocument()
  })

  it('shows a graceful message for a 403', async () => {
    server.use(http.get(`${API}/admin/cms/theme`, () => fail(403, 'FORBIDDEN', 'Access denied')), http.get(`${API}/admin/settings`, () => ok({ groups: [] })), http.get(`${API}/site/config`, () => ok({})))
    renderApp('/theme', 'SUPER_ADMIN')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Only a super admin/)
  })
})

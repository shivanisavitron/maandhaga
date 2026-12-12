import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { colors, sizes } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'

function useLists() {
  server.use(http.get(`${API}/admin/sizes`, () => ok(sizes)), http.get(`${API}/admin/colors`, () => ok(colors)))
}

describe('Sizes and colours page', () => {
  it('lists sizes in order and colours with their codes', async () => {
    useLists()
    renderApp('/sizes-colors')
    const sizeTable = await screen.findByRole('table', { name: 'Sizes' })
    expect(await within(sizeTable).findByText('M')).toBeInTheDocument()
    const colourTable = screen.getByRole('table', { name: 'Colours' })
    expect(await within(colourTable).findByText('#C0392B')).toBeInTheDocument()
    expect(within(colourTable).getByText('Blue')).toBeInTheDocument()
  })

  it('adds a size', async () => {
    useLists()
    let body: unknown
    server.use(
      http.post(`${API}/admin/sizes`, async ({ request }) => {
        body = await request.json()
        return ok({ id: 9, label: 'XL', sortOrder: 50 }, 201)
      }),
    )
    renderApp('/sizes-colors')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add size' }))
    const dialog = screen.getByRole('dialog', { name: 'Add size' })
    await u.click(within(dialog).getByRole('button', { name: 'Add size' }))
    expect(await within(dialog).findByText('Label is required')).toBeInTheDocument()
    await u.type(within(dialog).getByLabelText(/^label/i), 'XL')
    await u.type(within(dialog).getByLabelText('Sort order'), '50')
    await u.click(within(dialog).getByRole('button', { name: 'Add size' }))
    await waitFor(() => expect(body).toEqual({ label: 'XL', sortOrder: 50 }))
  })

  it('shows SIZE_EXISTS on the label field', async () => {
    useLists()
    server.use(http.post(`${API}/admin/sizes`, () => fail(409, 'SIZE_EXISTS', 'That size already exists.')))
    renderApp('/sizes-colors')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add size' }))
    const dialog = screen.getByRole('dialog')
    await u.type(within(dialog).getByLabelText(/^label/i), 'M')
    await u.click(within(dialog).getByRole('button', { name: 'Add size' }))
    expect(await within(dialog).findByText('That size already exists.')).toBeInTheDocument()
  })

  it('validates the colour code format and syncs the colour picker', async () => {
    useLists()
    let body: unknown
    server.use(
      http.post(`${API}/admin/colors`, async ({ request }) => {
        body = await request.json()
        return ok({ id: 12, name: 'Rose', hexCode: '#E8A0B4' }, 201)
      }),
    )
    renderApp('/sizes-colors')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add colour' }))
    const dialog = screen.getByRole('dialog', { name: 'Add colour' })
    await u.type(within(dialog).getByLabelText(/^name/i), 'Rose')
    const hex = within(dialog).getByLabelText(/^colour code/i)
    await u.clear(hex)
    await u.type(hex, 'pink')
    await u.click(within(dialog).getByRole('button', { name: 'Add colour' }))
    expect(await within(dialog).findByText(/#RRGGBB/, { selector: 'p[role="alert"]' })).toBeInTheDocument()
    await u.clear(hex)
    await u.type(hex, '#e8a0b4')
    expect(within(dialog).getByLabelText('Pick a colour')).toHaveValue('#e8a0b4')
    await u.click(within(dialog).getByRole('button', { name: 'Add colour' }))
    await waitFor(() => expect(body).toEqual({ name: 'Rose', hexCode: '#E8A0B4' }))
  })

  it('shows the in-use rule when deleting a colour that products use', async () => {
    useLists()
    server.use(http.delete(`${API}/admin/colors/10`, () => fail(409, 'COLOR_IN_USE', 'Products still use this colour.')))
    renderApp('/sizes-colors')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete colour Red' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete colour?' })
    await u.click(within(dialog).getByRole('button', { name: 'Delete colour' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Products still use this colour.')
  })
})

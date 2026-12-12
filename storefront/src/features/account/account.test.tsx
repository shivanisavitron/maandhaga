import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { address } from '../../test/commerceFixtures'
import { API, fail, ok, user } from '../../test/fixtures'
import { server } from '../../test/server'
import { renderApp } from '../../test/utils'
import type { Address } from '../../types/checkout'
import { changePasswordSchema, profileSchema, toProfileRequest } from './profileSchemas'

describe('profile schemas', () => {
  it('accepts a name and an optional valid phone, trims, and normalises the phone to 10 digits', () => {
    expect(profileSchema.safeParse({ name: ' Asha ', phone: '' }).success).toBe(true)
    expect(profileSchema.safeParse({ name: 'Asha', phone: '+91 98765 43210' }).success).toBe(true)
    expect(toProfileRequest({ name: '  Asha V ', phone: '+91 98765-43210' })).toEqual({ name: 'Asha V', phone: '9876543210' })
    expect(toProfileRequest({ name: 'Asha', phone: '  ' })).toEqual({ name: 'Asha', phone: '' })
  })

  it('rejects an empty name, a long name and an invalid phone', () => {
    expect(profileSchema.safeParse({ name: '  ', phone: '' }).success).toBe(false)
    expect(profileSchema.safeParse({ name: 'x'.repeat(121), phone: '' }).success).toBe(false)
    expect(profileSchema.safeParse({ name: 'Asha', phone: '12345' }).success).toBe(false)
  })

  it('applies the server password rule, the confirmation and "different from current"', () => {
    const base = { currentPassword: 'OldPass123', newPassword: 'NewPass456', confirm: 'NewPass456' }
    expect(changePasswordSchema.safeParse(base).success).toBe(true)
    expect(changePasswordSchema.safeParse({ ...base, newPassword: 'short1A', confirm: 'short1A' }).success).toBe(false)
    expect(changePasswordSchema.safeParse({ ...base, newPassword: 'alllowercase1', confirm: 'alllowercase1' }).success).toBe(false)
    expect(changePasswordSchema.safeParse({ ...base, confirm: 'Different789' }).success).toBe(false)
    expect(changePasswordSchema.safeParse({ ...base, newPassword: 'OldPass123', confirm: 'OldPass123' }).success).toBe(false)
  })
})

describe('account area access', () => {
  it('sends a guest to the login page and remembers where they wanted to go', async () => {
    const { router } = renderApp('/account/orders', null)
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.search).toBe('?next=%2Faccount%2Forders')
  })

  it('signs out from the account navigation and lands on the home page', async () => {
    let loggedOut = false
    server.use(
      http.post(`${API}/auth/logout`, () => {
        loggedOut = true
        return ok(null)
      }),
      http.get(`${API}/home`, () => ok({ heroBanners: [], festiveBanners: [], promoBanners: [], sections: [] })),
    )
    const { router, store } = renderApp('/account', 'CUSTOMER')
    const nav = await screen.findByRole('navigation', { name: 'Account' })
    expect(within(nav).getByRole('link', { name: 'Wishlist' })).toHaveAttribute('href', '/wishlist')
    expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/account/orders')
    await userEvent.setup().click(within(nav).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(loggedOut).toBe(true)
    expect(store.getState().auth.status).toBe('anonymous')
  })
})

describe('profile page', () => {
  it('shows inline validation messages', async () => {
    renderApp('/account', 'CUSTOMER')
    const u = userEvent.setup()
    const name = await screen.findByLabelText('Full name')
    expect(name).toHaveValue('Asha Verma')
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly')
    await u.clear(name)
    await u.type(screen.getByLabelText('Mobile number (optional)'), '12345')
    await u.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Enter your name')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid 10-digit Indian mobile number')).toBeInTheDocument()
  })

  it('saves the profile (PUT /me) and updates the signed-in user', async () => {
    let body: unknown
    server.use(
      http.put(`${API}/me`, async ({ request }) => {
        body = await request.json()
        return ok(user({ name: 'Asha V', phone: '9876543210' }))
      }),
    )
    const { store } = renderApp('/account', 'CUSTOMER')
    const u = userEvent.setup()
    const name = await screen.findByLabelText('Full name')
    await u.clear(name)
    await u.type(name, 'Asha V')
    await u.type(screen.getByLabelText('Mobile number (optional)'), '+91 98765 43210')
    await u.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Your details have been saved.')).toBeInTheDocument()
    expect(body).toEqual({ name: 'Asha V', phone: '9876543210' })
    expect(store.getState().auth.user?.name).toBe('Asha V')
  })

  it('shows a server field error on the field and other failures in a banner', async () => {
    server.use(http.put(`${API}/me`, () => fail(400, 'VALIDATION_FAILED', 'Validation failed', [{ field: 'phone', message: 'must be a valid Indian mobile number' }])))
    renderApp('/account', 'CUSTOMER')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Mobile number (optional)'), '9876543210')
    await u.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('must be a valid Indian mobile number')).toBeInTheDocument()

    server.use(http.put(`${API}/me`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    await u.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
  })
})

describe('change password', () => {
  async function fill(u: ReturnType<typeof userEvent.setup>, current: string, next: string, confirm: string) {
    await u.type(await screen.findByLabelText('Current password'), current)
    await u.type(screen.getByLabelText('New password'), next)
    await u.type(screen.getByLabelText('Confirm new password'), confirm)
    await u.click(screen.getByRole('button', { name: 'Update password' }))
  }

  it('validates the new password and the confirmation before calling the API', async () => {
    let called = false
    server.use(http.put(`${API}/me/password`, () => ((called = true), ok(null))))
    renderApp('/account', 'CUSTOMER')
    const u = userEvent.setup()
    await fill(u, 'OldPass123', 'weak', 'other')
    expect(await screen.findByText('Use at least 8 characters')).toBeInTheDocument()
    expect(screen.getByText('The passwords do not match')).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('changes the password and keeps the fresh session token', async () => {
    let body: unknown
    server.use(
      http.put(`${API}/me/password`, async ({ request }) => {
        body = await request.json()
        return ok({ accessToken: 'token-2', tokenType: 'Bearer', expiresIn: 900, user: user() })
      }),
    )
    const { store } = renderApp('/account', 'CUSTOMER')
    await fill(userEvent.setup(), 'OldPass123', 'NewPass456', 'NewPass456')
    expect(await screen.findByText(/Your password has been changed/)).toBeInTheDocument()
    expect(body).toEqual({ currentPassword: 'OldPass123', newPassword: 'NewPass456' })
    expect(store.getState().auth.accessToken).toBe('token-2')
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  it('puts INVALID_CURRENT_PASSWORD on the current password field', async () => {
    server.use(http.put(`${API}/me/password`, () => fail(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect')))
    renderApp('/account', 'CUSTOMER')
    await fill(userEvent.setup(), 'WrongPass1', 'NewPass456', 'NewPass456')
    expect(await screen.findByText('Your current password is incorrect')).toBeInTheDocument()
  })
})

describe('addresses page', () => {
  interface Book {
    list: Address[]
    calls: string[]
  }
  function serveAddresses(initial: Address[]): Book {
    const book: Book = { list: initial, calls: [] }
    server.use(http.get(`${API}/me/addresses`, () => ok(book.list)))
    return book
  }
  const second = () => address(2, { fullName: 'Meera Rao', line1: '4 Park Street', city: 'Kolkata', state: 'West Bengal', pincode: '700016', isDefault: false })

  it('lists the saved addresses with the default marked, and offers "make default" only on the others', async () => {
    serveAddresses([address(1), second()])
    renderApp('/account/addresses', 'CUSTOMER')
    await screen.findByText('Meera Rao')
    const items = screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('Mobile'))
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Default')).toBeInTheDocument()
    expect(within(items[0]).queryByRole('button', { name: /default/i })).not.toBeInTheDocument()
    expect(within(items[1]).getByRole('button', { name: /Make the address of Meera Rao/ })).toBeInTheDocument()
  })

  it('shows an empty state and an error banner with retry', async () => {
    server.use(http.get(`${API}/me/addresses`, () => fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.')))
    renderApp('/account/addresses', 'CUSTOMER')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    server.use(http.get(`${API}/me/addresses`, () => ok([])))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'No saved addresses yet' })).toBeInTheDocument()
  })

  it('validates the form inline and creates an address (POST /me/addresses)', async () => {
    const book = serveAddresses([address(1)])
    let body: unknown
    server.use(
      http.post(`${API}/me/addresses`, async ({ request }) => {
        body = await request.json()
        book.list = [...book.list, address(3, { fullName: 'Isha Nair', isDefault: false })]
        return ok(address(3), 201)
      }),
    )
    renderApp('/account/addresses', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add a new address' }))
    // The name is prefilled from the account; clearing it shows the message.
    await u.clear(screen.getByLabelText('Full name'))
    await u.click(screen.getByRole('button', { name: 'Save address' }))
    expect(await screen.findByText('Enter the recipient name')).toBeInTheDocument()
    expect(screen.getByText('Enter a mobile number')).toBeInTheDocument()
    expect(screen.getByText('Select a state')).toBeInTheDocument()
    expect(screen.getByText('Enter the PIN code')).toBeInTheDocument()

    const form = screen.getByRole('form', { name: 'New address' })
    await u.type(within(form).getByLabelText('Full name'), 'Isha Nair')
    await u.type(within(form).getByLabelText('Mobile number'), '98765 43210')
    await u.type(within(form).getByLabelText('Address line 1'), '7 Lake View')
    await u.type(within(form).getByLabelText('City'), 'Kochi')
    await u.selectOptions(within(form).getByLabelText('State'), 'Kerala')
    await u.type(within(form).getByLabelText('PIN code'), '682001')
    await u.click(within(form).getByLabelText('Make this my default address'))
    await u.click(within(form).getByRole('button', { name: 'Save address' }))

    expect(await screen.findByText('Your address has been saved.')).toBeInTheDocument()
    expect(body).toEqual({
      fullName: 'Isha Nair',
      phone: '9876543210',
      line1: '7 Lake View',
      city: 'Kochi',
      state: 'Kerala',
      pincode: '682001',
      type: 'HOME',
      isDefault: true,
    })
    expect(await screen.findByText(/Isha Nair/)).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'New address' })).not.toBeInTheDocument()
  })

  it('shows the address limit error from the server in the form', async () => {
    serveAddresses([address(1)])
    server.use(http.post(`${API}/me/addresses`, () => fail(422, 'ADDRESS_LIMIT_REACHED', 'Limit reached')))
    renderApp('/account/addresses', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add a new address' }))
    const form = screen.getByRole('form', { name: 'New address' })
    await u.type(within(form).getByLabelText('Full name'), 'Isha Nair')
    await u.type(within(form).getByLabelText('Mobile number'), '9876543210')
    await u.type(within(form).getByLabelText('Address line 1'), '7 Lake View')
    await u.type(within(form).getByLabelText('City'), 'Kochi')
    await u.selectOptions(within(form).getByLabelText('State'), 'Kerala')
    await u.type(within(form).getByLabelText('PIN code'), '682001')
    await u.click(within(form).getByRole('button', { name: 'Save address' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('maximum number of saved addresses')
  })

  it('edits an address (PUT /me/addresses/{id}) with the current values prefilled', async () => {
    const book = serveAddresses([address(1), second()])
    let body: unknown
    server.use(
      http.put(`${API}/me/addresses/2`, async ({ request }) => {
        body = await request.json()
        book.list = [address(1), { ...second(), city: 'Howrah' }]
        return ok({ ...second(), city: 'Howrah' })
      }),
    )
    renderApp('/account/addresses', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /Edit address of Meera Rao/ }))
    const form = screen.getByRole('form', { name: 'Edit address' })
    expect(within(form).getByLabelText('Full name')).toHaveValue('Meera Rao')
    expect(within(form).getByLabelText('State')).toHaveValue('West Bengal')
    const city = within(form).getByLabelText('City')
    await u.clear(city)
    await u.type(city, 'Howrah')
    await u.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Your address has been updated.')).toBeInTheDocument()
    expect(body).toMatchObject({ fullName: 'Meera Rao', city: 'Howrah', pincode: '700016', isDefault: false })
    expect(await screen.findByText(/Howrah, West Bengal/)).toBeInTheDocument()
  })

  it('makes an address the default (PATCH /me/addresses/{id}/default)', async () => {
    const book = serveAddresses([address(1), second()])
    let patched = false
    server.use(
      http.patch(`${API}/me/addresses/2/default`, () => {
        patched = true
        book.list = [{ ...second(), isDefault: true }, { ...address(1), isDefault: false }]
        return ok({ ...second(), isDefault: true })
      }),
    )
    renderApp('/account/addresses', 'CUSTOMER')
    await userEvent.setup().click(await screen.findByRole('button', { name: /Make the address of Meera Rao/ }))
    expect(await screen.findByText('Your default address has been updated.')).toBeInTheDocument()
    expect(patched).toBe(true)
    await waitFor(() => expect(screen.queryByRole('button', { name: /Make the address of Meera Rao/ })).not.toBeInTheDocument())
  })

  it('asks before deleting, then deletes (DELETE /me/addresses/{id})', async () => {
    const book = serveAddresses([address(1), second()])
    let deleted = false
    server.use(
      http.delete(`${API}/me/addresses/2`, () => {
        deleted = true
        book.list = [address(1)]
        return ok(null)
      }),
    )
    renderApp('/account/addresses', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /Delete address of Meera Rao/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this address?' })
    // Keeping the address does nothing.
    await u.click(within(dialog).getByRole('button', { name: 'Keep address' }))
    expect(deleted).toBe(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await u.click(screen.getByRole('button', { name: /Delete address of Meera Rao/ }))
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete address' }))
    expect(await screen.findByText('The address has been deleted.')).toBeInTheDocument()
    expect(deleted).toBe(true)
    await waitFor(() => expect(screen.queryByText(/Meera Rao/)).not.toBeInTheDocument())
  })

  it('reports a delete failure inside the dialog', async () => {
    serveAddresses([address(1), second()])
    server.use(http.delete(`${API}/me/addresses/2`, () => fail(404, 'NOT_FOUND', 'Address not found')))
    renderApp('/account/addresses', 'CUSTOMER')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /Delete address of Meera Rao/ }))
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete address' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('no longer exists')
  })
})

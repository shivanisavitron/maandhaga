import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { useState } from 'react'
import { ImageField } from '../../components/common/ImageField'
import { asset } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp, renderWithProviders } from '../../test/utils'
import { validateImageFile } from './api'

describe('validateImageFile', () => {
  it('accepts the four image types up to 5 MB', () => {
    expect(validateImageFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull()
    expect(validateImageFile(new File(['x'], 'a.webp', { type: 'image/webp' }))).toBeNull()
  })
  it('rejects other types, empty files and files over 5 MB', () => {
    expect(validateImageFile(new File(['x'], 'a.svg', { type: 'image/svg+xml' }))).toMatch(/not a JPEG/)
    expect(validateImageFile(new File([], 'a.png', { type: 'image/png' }))).toMatch(/empty/)
    const big = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
    expect(validateImageFile(big)).toMatch(/larger than 5 MB/)
  })
})

describe('Media library page', () => {
  it('shows the uploaded images in a grid with size and dimensions', async () => {
    server.use(http.get(`${API}/admin/media`, () => ok(page([asset(), asset({ id: 10, originalFilename: 'second.jpg', url: '/media/library/cd34.jpg' })], { size: 24 }))))
    renderApp('/media')
    expect(await screen.findByText('lib.png')).toBeInTheDocument()
    expect(screen.getByText('second.jpg')).toBeInTheDocument()
    expect(screen.getAllByText(/800×1000/)).toHaveLength(2)
  })

  it('shows an empty state', async () => {
    server.use(http.get(`${API}/admin/media`, () => ok(page([]))))
    renderApp('/media')
    expect(await screen.findByText('No images yet')).toBeInTheDocument()
  })

  it('uploads valid files, reports invalid ones and reloads the grid', async () => {
    let uploads = 0
    let listCalls = 0
    server.use(
      http.get(`${API}/admin/media`, () => {
        listCalls++
        return ok(page([]))
      }),
      http.post(`${API}/admin/media`, () => {
        uploads++
        return ok(asset(), 201)
      }),
    )
    renderApp('/media')
    await screen.findByText('No images yet')
    await userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText('Choose images to upload'), [
      new File(['a'], 'ok.png', { type: 'image/png' }),
      new File(['b'], 'notes.txt', { type: 'text/plain' }),
    ])
    expect(await screen.findByText('Image uploaded.')).toBeInTheDocument()
    expect(uploads).toBe(1)
    const alert = await screen.findByText('Some files were not uploaded')
    expect(alert.closest('[role="alert"]')).toHaveTextContent('notes.txt')
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(2))
  })

  it('surfaces a server upload error for a file', async () => {
    server.use(
      http.get(`${API}/admin/media`, () => ok(page([]))),
      http.post(`${API}/admin/media`, () => fail(400, 'IMAGE_TOO_LARGE', 'Image is too large.')),
    )
    renderApp('/media')
    await screen.findByText('No images yet')
    await userEvent.upload(screen.getByLabelText('Choose images to upload'), new File(['a'], 'ok.png', { type: 'image/png' }))
    expect(await screen.findByText(/Image is too large\./)).toBeInTheDocument()
  })

  it('deletes an image after confirmation', async () => {
    let deleted = 0
    server.use(
      http.get(`${API}/admin/media`, () => ok(page([asset()]))),
      http.delete(`${API}/admin/media/9`, () => {
        deleted++
        return ok(null)
      }),
    )
    renderApp('/media')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete lib.png' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete image' }))
    await waitFor(() => expect(deleted).toBe(1))
    expect(await screen.findByText('Image deleted.')).toBeInTheDocument()
  })

  it('warns that an image still in use cannot be deleted and keeps the dialog open', async () => {
    server.use(
      http.get(`${API}/admin/media`, () => ok(page([asset()]))),
      http.delete(`${API}/admin/media/9`, () => fail(409, 'MEDIA_IN_USE', 'Media is in use.')),
    )
    renderApp('/media')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete lib.png' }))
    const dialog = screen.getByRole('dialog')
    await u.click(within(dialog).getByRole('button', { name: 'Delete image' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/still used by a product, category, banner/i)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('ImagePicker via ImageField', () => {
  function Harness() {
    const [url, setUrl] = useState('')
    return (
      <>
        <ImageField label="Category image" value={url} onChange={setUrl} />
        <output data-testid="value">{url}</output>
      </>
    )
  }

  it('opens the library, selects an existing image and stores its url', async () => {
    server.use(http.get(`${API}/admin/media`, () => ok(page([asset()]))))
    renderWithProviders(<Harness />)
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Choose Category image' }))
    const dialog = await screen.findByRole('dialog', { name: 'Choose category image' })
    await u.click(await within(dialog).findByRole('button', { name: 'Select lib.png' }))
    expect(screen.getByTestId('value')).toHaveTextContent('/media/library/ab12.png')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Remove Category image' }))
    expect(screen.getByTestId('value')).toBeEmptyDOMElement()
  })

  it('uploads a new image inside the picker', async () => {
    let uploaded = 0
    server.use(
      http.get(`${API}/admin/media`, () => ok(page([]))),
      http.post(`${API}/admin/media`, () => {
        uploaded++
        return ok(asset(), 201)
      }),
    )
    renderWithProviders(<Harness />)
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Choose Category image' }))
    const dialog = await screen.findByRole('dialog')
    await u.upload(await within(dialog).findByLabelText('Choose images to upload'), new File(['a'], 'new.png', { type: 'image/png' }))
    await waitFor(() => expect(uploaded).toBe(1))
  })
})

import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import { filenameFromDisposition, type Subscriber } from './api'

const subscribers: Subscriber[] = [
  { id: 3, email: 'asha@example.com', status: 'SUBSCRIBED', subscribedAt: '2026-11-01T08:00:00Z' },
  { id: 2, email: 'ravi@example.com', status: 'UNSUBSCRIBED', subscribedAt: '2026-10-01T08:00:00Z', unsubscribedAt: '2026-10-20T08:00:00Z' },
]

const CSV = 'email,status,subscribed_at,unsubscribed_at\r\nasha@example.com,SUBSCRIBED,2026-11-01T08:00:00Z,\r\n'

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

describe('filenameFromDisposition', () => {
  it('reads quoted, bare and RFC 5987 names', () => {
    expect(filenameFromDisposition('attachment; filename="newsletter-subscribers-2026-11-20.csv"')).toBe('newsletter-subscribers-2026-11-20.csv')
    expect(filenameFromDisposition('attachment; filename=list.csv')).toBe('list.csv')
    expect(filenameFromDisposition("attachment; filename*=UTF-8''caf%C3%A9.csv")).toBe('café.csv')
    expect(filenameFromDisposition(null)).toBeNull()
    expect(filenameFromDisposition('inline')).toBeNull()
  })
})

describe('Newsletter page', () => {
  it('lists subscribers with their status and dates', async () => {
    server.use(http.get(`${API}/admin/newsletter`, () => ok(page(subscribers))))
    renderApp('/newsletter')
    expect(await screen.findByText('asha@example.com')).toBeInTheDocument()
    expect(screen.getByText('Subscribed', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Unsubscribed', { selector: 'span' })).toBeInTheDocument()
  })

  it('filters by search and status', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${API}/admin/newsletter`, ({ request }) => {
        queries.push(new URL(request.url).search)
        return ok(page(subscribers))
      }),
    )
    renderApp('/newsletter')
    const u = userEvent.setup()
    await screen.findByText('asha@example.com')
    await u.selectOptions(screen.getByLabelText('Status'), 'SUBSCRIBED')
    await waitFor(() => expect(queries.at(-1)).toBe('?status=SUBSCRIBED&page=0&size=20'))
    await u.type(screen.getByRole('searchbox', { name: 'Search subscribers' }), 'asha')
    await waitFor(() => expect(queries.at(-1)).toBe('?q=asha&status=SUBSCRIBED&page=0&size=20'))
  })

  it('shows an empty state and an error banner with retry', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/admin/newsletter`, () => {
        calls++
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(page([]))
      }),
    )
    renderApp('/newsletter')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No subscribers yet')).toBeInTheDocument()
  })

  describe('CSV export', () => {
    const created: Blob[] = []
    const downloads: { name: string; href: string }[] = []

    beforeEach(() => {
      created.length = 0
      downloads.length = 0
      URL.createObjectURL = vi.fn((blob: Blob) => {
        created.push(blob)
        return 'blob:test-url'
      })
      URL.revokeObjectURL = vi.fn()
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push({ name: this.download, href: this.href })
      })
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('downloads the file the server sends, with its file name, and passes the current filters', async () => {
      const queries: string[] = []
      server.use(
        http.get(`${API}/admin/newsletter`, () => ok(page(subscribers))),
        http.get(`${API}/admin/newsletter/export`, ({ request }) => {
          queries.push(new URL(request.url).search)
          return new HttpResponse(CSV, {
            headers: { 'Content-Type': 'text/csv;charset=UTF-8', 'Content-Disposition': 'attachment; filename="newsletter-subscribers-2026-11-20.csv"' },
          })
        }),
      )
      renderApp('/newsletter')
      const u = userEvent.setup()
      await screen.findByText('asha@example.com')
      await u.selectOptions(screen.getByLabelText('Status'), 'SUBSCRIBED')
      await screen.findByText('asha@example.com')
      await u.click(screen.getByRole('button', { name: 'Export CSV' }))
      await waitFor(() => expect(downloads).toHaveLength(1))
      expect(queries).toEqual(['?status=SUBSCRIBED'])
      expect(downloads[0].name).toBe('newsletter-subscribers-2026-11-20.csv')
      expect(downloads[0].href).toBe('blob:test-url')
      expect(await readBlob(created[0])).toBe(CSV)
      await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-url'))
      expect(await screen.findByText('Downloaded newsletter-subscribers-2026-11-20.csv.')).toBeInTheDocument()
    })

    it('shows the real server message when the export fails', async () => {
      server.use(
        http.get(`${API}/admin/newsletter`, () => ok(page(subscribers))),
        http.get(`${API}/admin/newsletter/export`, () => fail(400, 'INVALID_PARAMETER', 'Unknown status FOO.')),
      )
      renderApp('/newsletter')
      await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }))
      expect(await screen.findByText('Unknown status FOO.')).toBeInTheDocument()
      expect(downloads).toHaveLength(0)
      expect(URL.createObjectURL).not.toHaveBeenCalled()
    })
  })
})

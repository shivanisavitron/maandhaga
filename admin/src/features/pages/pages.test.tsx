import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../test/server'
import { API, fail, ok, renderApp } from '../../test/utils'
import { isSeeded, validatePage, type CmsPage } from './api'
import { applyFormat } from './editorFormat'
import { previewDocument, sanitizePreviewHtml } from './sanitize'

function pageDto(over: Partial<CmsPage> & Pick<CmsPage, 'id' | 'slug' | 'title'>): CmsPage {
  return { bodyHtml: '<p>Hello</p>', published: true, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-19T10:00:00Z', ...over }
}

const about = pageDto({ id: 1, slug: 'about', title: 'About us' })
const custom = pageDto({ id: 2, slug: 'size-guide', title: 'Size guide', published: false })

describe('sanitizePreviewHtml', () => {
  it('drops scripts, styles, iframes, forms and event handlers but keeps formatting', () => {
    const out = sanitizePreviewHtml(
      '<h2 onclick="x()">Hi</h2><script>alert(1)</script><style>p{}</style><iframe src="https://e.test"></iframe><form><input></form><p style="color:red">A <strong>b</strong></p>',
    )
    expect(out).toBe('<h2>Hi</h2><p>A <strong>b</strong></p>')
  })

  it('removes javascript: and data: URLs and adds rel=nofollow to links', () => {
    expect(sanitizePreviewHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a rel="nofollow">x</a>')
    expect(sanitizePreviewHtml('<a href="/shop">x</a>')).toBe('<a href="/shop" rel="nofollow">x</a>')
    expect(sanitizePreviewHtml('<img src="data:image/png;base64,AAAA" onerror="x()" alt="a">')).toBe('<img alt="a">')
    expect(sanitizePreviewHtml('<img src="/media/a.png" alt="a" width="100">')).toBe('<img src="/media/a.png" alt="a" width="100">')
    expect(sanitizePreviewHtml('<img src="http://e.test/a.png">')).toBe('<img>')
  })

  it('unwraps unknown tags and escapes text', () => {
    expect(sanitizePreviewHtml('<custom-tag>text &amp; <b>bold</b></custom-tag>')).toBe('text &amp; <b>bold</b>')
    expect(sanitizePreviewHtml('')).toBe('')
    expect(previewDocument('<p>x</p>')).toContain('<body><p>x</p></body>')
  })
})

describe('applyFormat', () => {
  it('wraps the selection and keeps it selected', () => {
    const r = applyFormat('Hello world', 6, 11, 'bold')
    expect(r.value).toBe('Hello <strong>world</strong>')
    expect(r.value.slice(r.selectionStart, r.selectionEnd)).toBe('world')
  })
  it('inserts a placeholder when nothing is selected', () => {
    expect(applyFormat('', 0, 0, 'h2').value).toBe('<h2>Heading</h2>\n')
  })
  it('builds lists from lines and links with an escaped address', () => {
    expect(applyFormat('a\nb', 0, 3, 'ul').value).toBe('<ul>\n  <li>a</li>\n  <li>b</li>\n</ul>\n')
    expect(applyFormat('go', 0, 2, 'link', '/shop?a=1&b="2"').value).toBe('<a href="/shop?a=1&amp;b=&quot;2&quot;">go</a>')
  })
})

describe('page validation', () => {
  it('requires a title and a clean slug', () => {
    expect(validatePage({ slug: 'Bad Slug', title: '', bodyHtml: '', seoTitle: '', seoDescription: '', published: true })).toEqual({
      slug: 'Use lower-case letters, digits and single hyphens',
      title: 'Title is required',
    })
    expect(validatePage({ slug: 'about-us', title: 'About', bodyHtml: '', seoTitle: '', seoDescription: '', published: true })).toEqual({})
    expect(isSeeded('terms')).toBe(true)
    expect(isSeeded('size-guide')).toBe(false)
  })
})

describe('Pages list', () => {
  it('lists pages with status and hides Delete for the seeded ones', async () => {
    server.use(http.get(`${API}/admin/cms/pages`, () => ok([about, custom])))
    renderApp('/pages', 'SUPER_ADMIN')
    expect(await screen.findByText('About us')).toBeInTheDocument()
    expect(screen.getByText('Draft')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete page About us' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete page Size guide' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit page About us' })).toHaveAttribute('href', '/pages/1')
  })

  it('deletes a custom page after confirmation', async () => {
    let deleted = false
    server.use(
      http.get(`${API}/admin/cms/pages`, () => ok(deleted ? [about] : [about, custom])),
      http.delete(`${API}/admin/cms/pages/2`, () => ((deleted = true), ok(null))),
    )
    renderApp('/pages', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Delete page Size guide' }))
    await u.click(within(screen.getByRole('dialog', { name: 'Delete page?' })).getByRole('button', { name: 'Delete page' }))
    await waitFor(() => expect(screen.queryByText('Size guide')).not.toBeInTheDocument())
  })
})

describe('Page editor', () => {
  it('keeps the slug of a seeded page fixed and previews the sanitised HTML in a sandboxed frame', async () => {
    server.use(http.get(`${API}/admin/cms/pages/1`, () => ok(about)))
    renderApp('/pages/1', 'SUPER_ADMIN')
    const slug = await screen.findByLabelText(/^Slug/)
    expect(slug).toHaveAttribute('readonly')
    const body = screen.getByLabelText('Page content (HTML)')
    expect(body).toHaveValue('<p>Hello</p>')
    const u = userEvent.setup()
    await u.clear(body)
    await u.click(body)
    await u.paste('<p>Safe</p><script>alert(1)</script><img src=x onerror=alert(1)>')
    const frame = screen.getByTitle('Page preview')
    expect(frame).toHaveAttribute('sandbox', '')
    const doc = frame.getAttribute('srcdoc') ?? ''
    expect(doc).toContain('<p>Safe</p>')
    expect(doc).not.toContain('<script')
    expect(doc).not.toContain('onerror')
  })

  it('saves and shows what the server stored, telling the user when markup was removed', async () => {
    let body: Record<string, unknown> = {}
    server.use(
      http.get(`${API}/admin/cms/pages/1`, () => ok(about)),
      http.put(`${API}/admin/cms/pages/1`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return ok({ ...about, title: 'About Maandhaga', bodyHtml: '<p>Clean</p>' })
      }),
    )
    renderApp('/pages/1', 'SUPER_ADMIN')
    const u = userEvent.setup()
    const title = await screen.findByLabelText(/^Title/)
    await u.clear(title)
    await u.type(title, 'About Maandhaga')
    const area = screen.getByLabelText('Page content (HTML)')
    await u.clear(area)
    await u.click(area)
    await u.paste('<p>Clean</p><script>x</script>')
    await u.click(screen.getByRole('button', { name: 'Save page' }))
    await waitFor(() => expect(body).toMatchObject({ slug: 'about', title: 'About Maandhaga', bodyHtml: '<p>Clean</p><script>x</script>', published: true, seoTitle: null }))
    expect(await screen.findByText(/Page saved/)).toBeInTheDocument()
    expect(screen.getByLabelText('Page content (HTML)')).toHaveValue('<p>Clean</p>')
    expect(screen.getByText(/removed some markup/)).toBeInTheDocument()
  })

  it('inserts markup with the toolbar', async () => {
    server.use(http.get(`${API}/admin/cms/pages/1`, () => ok({ ...about, bodyHtml: '' })))
    renderApp('/pages/1', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'H2' }))
    expect(screen.getByLabelText('Page content (HTML)')).toHaveValue('<h2>Heading</h2>\n')
  })

  it('rejects an unsafe link address in the toolbar', async () => {
    server.use(http.get(`${API}/admin/cms/pages/1`, () => ok(about)))
    renderApp('/pages/1', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Link' }))
    await u.type(screen.getByLabelText('Link address'), 'javascript:alert(1)')
    await u.click(screen.getByRole('button', { name: 'Insert link' }))
    expect(await screen.findByText(/site path/)).toBeInTheDocument()
  })

  it('creates a new page, reports SLUG_TAKEN on the slug field, then opens the saved page', async () => {
    let attempts = 0
    server.use(
      http.post(`${API}/admin/cms/pages`, () => {
        attempts++
        return attempts === 1 ? fail(409, 'SLUG_TAKEN', 'A page with this slug already exists') : ok(pageDto({ id: 9, slug: 'size-chart', title: 'Size chart' }), 201)
      }),
      http.get(`${API}/admin/cms/pages/9`, () => ok(pageDto({ id: 9, slug: 'size-chart', title: 'Size chart' }))),
    )
    renderApp('/pages/new', 'SUPER_ADMIN')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText(/^Title/), 'Size chart')
    await u.click(screen.getByRole('button', { name: 'Create page' }))
    expect(await screen.findByText('Slug is required')).toBeInTheDocument()
    await u.type(screen.getByLabelText(/^Slug/), 'size-chart')
    await u.click(screen.getByRole('button', { name: 'Create page' }))
    expect(await screen.findByText('A page with this slug already exists')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Create page' }))
    expect(await screen.findByRole('button', { name: 'Save page' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Slug/)).toHaveValue('size-chart')
  })

  it('shows a not-found error for an unknown page', async () => {
    server.use(http.get(`${API}/admin/cms/pages/77`, () => fail(404, 'NOT_FOUND', 'Page not found')))
    renderApp('/pages/77', 'SUPER_ADMIN')
    expect(await screen.findByRole('alert')).toHaveTextContent('Page not found')
  })
})

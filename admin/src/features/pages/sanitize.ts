/**
 * Browser-side preview sanitiser. It mirrors the server allow-list (docs/api/cms.md, Pages) so the preview shows
 * roughly what the server will store. It is NOT the security boundary: the server sanitises on every write, and the
 * preview is additionally rendered inside a sandboxed iframe. The output is rebuilt from an allow-list, never copied.
 */

const ALLOWED_TAGS = new Set([
  'p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sub', 'sup',
  'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'a', 'img', 'figure', 'figcaption',
])

/** Elements removed together with everything inside them. */
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'textarea', 'select', 'button', 'svg', 'math', 'noscript', 'template', 'title', 'head', 'link', 'meta', 'base'])

const VOID = new Set(['br', 'hr', 'img'])

function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(s: string): string {
  return escapeText(s).replace(/"/g, '&quot;')
}

function safeHref(value: string): string | null {
  const v = value.trim()
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v
  if (v.startsWith('/') && !v.startsWith('//')) return v
  return null
}

function safeImageSrc(value: string): string | null {
  const v = value.trim()
  if (/^https:\/\//i.test(v)) return v
  if ((v.startsWith('/media/') || v.startsWith('/placeholders/')) && !v.includes('..') && !v.includes('//')) return v
  return null
}

function attributes(el: Element, tag: string): string {
  const out: string[] = []
  const get = (n: string) => el.getAttribute(n)
  const cls = get('class')
  if (cls && /^[A-Za-z0-9 _-]{1,80}$/.test(cls)) out.push(`class="${escapeAttr(cls)}"`)
  if (tag === 'a') {
    const href = get('href')
    const safe = href ? safeHref(href) : null
    if (safe) out.push(`href="${escapeAttr(safe)}"`)
    out.push('rel="nofollow"')
  } else if (tag === 'img') {
    const src = get('src')
    const safe = src ? safeImageSrc(src) : null
    if (safe) out.push(`src="${escapeAttr(safe)}"`)
    for (const n of ['alt', 'title']) {
      const v = get(n)
      if (v !== null) out.push(`${n}="${escapeAttr(v)}"`)
    }
    for (const n of ['width', 'height']) {
      const v = get(n)
      if (v && /^[0-9]{1,4}$/.test(v)) out.push(`${n}="${v}"`)
    }
  } else if (tag === 'td' || tag === 'th') {
    for (const n of ['colspan', 'rowspan']) {
      const v = get(n)
      if (v && /^[0-9]{1,2}$/.test(v)) out.push(`${n}="${v}"`)
    }
  }
  return out.length ? ` ${out.join(' ')}` : ''
}

function render(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '')
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (DROP_WITH_CONTENT.has(tag)) return ''
  const inner = Array.from(el.childNodes).map(render).join('')
  if (!ALLOWED_TAGS.has(tag)) return inner
  if (VOID.has(tag)) return `<${tag}${attributes(el, tag)}>`
  return `<${tag}${attributes(el, tag)}>${inner}</${tag}>`
}

/** Allow-list sanitise `html` for preview. Empty input gives an empty string. */
export function sanitizePreviewHtml(html: string): string {
  if (!html.trim()) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.body.childNodes).map(render).join('')
}

/** Full document for the sandboxed preview iframe (no scripts run: `sandbox=""`). */
export function previewDocument(sanitisedBody: string): string {
  const css =
    "body{margin:0;padding:24px;font:16px/1.7 Inter,system-ui,sans-serif;color:#252525;background:#fff}" +
    "h1,h2,h3,h4{font-family:'Cormorant Garamond','Times New Roman',serif;font-weight:500;line-height:1.2;color:#252525}" +
    "a{color:#252525}blockquote{margin:1em 0;padding-left:1em;border-left:2px solid #D8C3B0;color:#777}" +
    "table{border-collapse:collapse;width:100%}td,th{border:1px solid #D8C3B0;padding:6px 10px;text-align:left}img{max-width:100%;height:auto}"
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${sanitisedBody}</body></html>`
}

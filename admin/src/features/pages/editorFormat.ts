/** Pure helpers for the toolbar of the page editor: wrap the selected text in HTML tags. */

export type FormatKind = 'h2' | 'h3' | 'bold' | 'italic' | 'ul' | 'ol' | 'quote' | 'link' | 'paragraph'

export interface EditResult {
  value: string
  selectionStart: number
  selectionEnd: number
}

function wrap(value: string, start: number, end: number, open: string, close: string, placeholder: string): EditResult {
  const selected = value.slice(start, end) || placeholder
  const next = value.slice(0, start) + open + selected + close + value.slice(end)
  const from = start + open.length
  return { value: next, selectionStart: from, selectionEnd: from + selected.length }
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/** Applies a toolbar action to the selection `[start, end)`. `url` is only used by `link`. */
export function applyFormat(value: string, start: number, end: number, kind: FormatKind, url = ''): EditResult {
  switch (kind) {
    case 'h2':
      return wrap(value, start, end, '<h2>', '</h2>\n', 'Heading')
    case 'h3':
      return wrap(value, start, end, '<h3>', '</h3>\n', 'Subheading')
    case 'paragraph':
      return wrap(value, start, end, '<p>', '</p>\n', 'Paragraph text')
    case 'bold':
      return wrap(value, start, end, '<strong>', '</strong>', 'bold text')
    case 'italic':
      return wrap(value, start, end, '<em>', '</em>', 'italic text')
    case 'quote':
      return wrap(value, start, end, '<blockquote>', '</blockquote>\n', 'Quote')
    case 'link':
      return wrap(value, start, end, `<a href="${escapeAttr(url.trim())}">`, '</a>', 'link text')
    case 'ul':
    case 'ol': {
      const lines = (value.slice(start, end) || 'Item one\nItem two').split('\n').filter((l) => l.trim() !== '')
      const items = lines.map((l) => `  <li>${l.trim()}</li>`).join('\n')
      const block = `<${kind}>\n${items}\n</${kind}>\n`
      const next = value.slice(0, start) + block + value.slice(end)
      return { value: next, selectionStart: start, selectionEnd: start + block.length }
    }
  }
}

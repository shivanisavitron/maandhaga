import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '../../../components/common/ui'
import { applyFormat, type FormatKind } from '../editorFormat'
import { previewDocument, sanitizePreviewHtml } from '../sanitize'
import { linkUrlError } from '../../settings/shared/validators'

const TOOLS: { kind: FormatKind; label: string; title: string }[] = [
  { kind: 'h2', label: 'H2', title: 'Heading' },
  { kind: 'h3', label: 'H3', title: 'Subheading' },
  { kind: 'paragraph', label: 'Paragraph', title: 'Paragraph' },
  { kind: 'bold', label: 'Bold', title: 'Bold' },
  { kind: 'italic', label: 'Italic', title: 'Italic' },
  { kind: 'ul', label: 'Bullet list', title: 'Bulleted list (one line per item)' },
  { kind: 'ol', label: 'Numbered list', title: 'Numbered list (one line per item)' },
  { kind: 'quote', label: 'Quote', title: 'Quote' },
]

interface HtmlEditorProps {
  value: string
  onChange: (value: string) => void
  error?: string
}

/** A textarea of HTML with tag-insert buttons, and a preview of the sanitised result in a sandboxed frame. */
export function HtmlEditor({ value, onChange, error }: HtmlEditorProps) {
  const id = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)
  const doc = useMemo(() => previewDocument(sanitizePreviewHtml(value)), [value])

  function apply(kind: FormatKind, url = '') {
    const el = area.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const result = applyFormat(value, start, end, kind, url)
    onChange(result.value)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  function insertLink() {
    const message = !linkUrl.trim() ? 'Enter the link address' : linkUrlError(linkUrl)
    if (message) {
      setLinkError(message)
      return
    }
    apply('link', linkUrl)
    setLinkOpen(false)
    setLinkUrl('')
    setLinkError(null)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Formatting">
        {TOOLS.map((t) => (
          <Button key={t.kind} variant="secondary" size="sm" title={t.title} aria-label={t.label} onClick={() => apply(t.kind)}>
            {t.label}
          </Button>
        ))}
        <Button variant="secondary" size="sm" aria-expanded={linkOpen} onClick={() => setLinkOpen((o) => !o)}>
          Link
        </Button>
      </div>
      {linkOpen ? (
        <div className="flex flex-wrap items-start gap-2 rounded-sm border border-nude/60 bg-beige/40 p-3">
          <div className="min-w-56 flex-1">
            <label htmlFor={`${id}-link`} className="text-xs font-medium uppercase tracking-wider text-muted">
              Link address
            </label>
            <input
              id={`${id}-link`}
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value)
                setLinkError(null)
              }}
              placeholder="/shop or https://..."
              aria-invalid={linkError ? true : undefined}
              className="mt-1.5 h-10 w-full rounded-sm border border-nude bg-brand-white px-3 text-sm focus:border-charcoal"
            />
            {linkError ? (
              <p role="alert" className="mt-1 text-xs text-danger">
                {linkError}
              </p>
            ) : (
              <p className="mt-1 text-xs text-muted">Select some text first, then insert. Links get rel="nofollow".</p>
            )}
          </div>
          <Button className="mt-6" onClick={insertLink}>
            Insert link
          </Button>
        </div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-body`} className="text-xs font-medium uppercase tracking-wider text-muted">
            Page content (HTML)
          </label>
          <textarea
            ref={area}
            id={`${id}-body`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={18}
            spellCheck
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-body-error` : `${id}-body-hint`}
            className={`w-full rounded-sm border bg-brand-white px-3 py-2 font-mono text-[13px] leading-relaxed text-charcoal hover:border-charcoal/40 focus:border-charcoal ${error ? 'border-danger' : 'border-nude'}`}
          />
          {error ? (
            <p id={`${id}-body-error`} role="alert" className="text-xs text-danger">
              {error}
            </p>
          ) : (
            <p id={`${id}-body-hint`} className="text-xs text-muted">
              Headings, paragraphs, lists, tables, links and images are kept. Scripts, forms, styles and event handlers are removed when you save.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">Preview of the sanitised result</span>
          <iframe title="Page preview" sandbox="" srcDoc={doc} className="h-[26rem] w-full rounded-sm border border-nude bg-brand-white" />
        </div>
      </div>
    </div>
  )
}

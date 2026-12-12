const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const dateOnly = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** `12 Nov 2026, 3:30 pm` in Indian time; empty string for a missing or invalid instant. */
export function formatDateTime(iso: string | null | undefined): string {
  const d = parse(iso)
  return d ? dateTime.format(d) : ''
}

export function formatDate(iso: string | null | undefined): string {
  const d = parse(iso)
  return d ? dateOnly.format(d) : ''
}

/** Link to a courier's tracking page: only http(s) is accepted (the store types the URL, but never trust a scheme). */
export function safeTrackingUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const u = url.trim()
  return /^https?:\/\//i.test(u) ? u : null
}

/** "Size M, Red" for an order line; empty when neither is known. */
export function variantLabel(line: { size?: string; color?: string }): string {
  return [line.size ? `Size ${line.size}` : null, line.color ?? null].filter(Boolean).join(', ')
}

/** Client-side mirrors of the API URL rules (CmsUrls) and small form helpers. */

function isSafePath(s: string): boolean {
  return s.startsWith('/') && !s.startsWith('//') && !s.includes('..') && !s.includes('\\') && !s.includes('//')
}

function isHttps(s: string): boolean {
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && u.hostname !== ''
  } catch {
    return false
  }
}

const MEDIA_MESSAGE = 'Must be a /media or /placeholders path, or an https URL'
const LINK_MESSAGE = 'Must be a site path starting with /, an https URL, mailto: or tel:'

/** /media/..., /placeholders/... or https://. Blank is valid (optional field). */
export function mediaUrlError(value: string): string | null {
  const s = value.trim()
  if (s === '') return null
  if (s.startsWith('/media/') || s.startsWith('/placeholders/')) return isSafePath(s) ? null : MEDIA_MESSAGE
  return isHttps(s) ? null : MEDIA_MESSAGE
}

/** Site path, https URL, mailto: or tel:. Blank is valid. */
export function linkUrlError(value: string): string | null {
  const s = value.trim()
  if (s === '') return null
  if (s.startsWith('/')) return isSafePath(s) ? null : LINK_MESSAGE
  const lower = s.toLowerCase()
  if (s === '#' || (lower.startsWith('mailto:') && s.length > 7) || (lower.startsWith('tel:') && s.length > 4) || isHttps(s)) return null
  return LINK_MESSAGE
}

export function httpsUrlError(value: string): string | null {
  const s = value.trim()
  if (s === '') return null
  return s.toLowerCase().startsWith('https://') && isHttps(s) ? null : 'Must be an https URL'
}

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** ISO instant -> value of an `<input type="datetime-local">` in the browser's time zone ('' when empty). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** `datetime-local` value (browser time zone) -> ISO instant, or null when empty/invalid. */
export function localInputToIso(value: string): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** `""` -> `null`, otherwise the trimmed text. */
export function blankToNull(text: string): string | null {
  const t = text.trim()
  return t === '' ? null : t
}

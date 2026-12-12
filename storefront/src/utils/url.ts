import { API_ORIGIN } from '../api/client'

/** True for same-site paths like `/shop?x=1` (not protocol-relative `//host`). */
export function isInternalPath(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')
}

/** CMS link rule (docs/api/cms.md): relative path, https, mailto or tel. Anything else (javascript:, data:) is rejected. */
export function isSafeHref(url: string | null | undefined): url is string {
  if (!url) return false
  const u = url.trim()
  if (isInternalPath(u)) return true
  return /^(https:\/\/|mailto:|tel:)/i.test(u)
}

/** Server-relative media (`/media/..`, `/placeholders/..`) is prefixed with the API origin when one is configured. */
export function mediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  if (/^https?:\/\//i.test(url)) return url
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`
}

/** Post-login redirect target taken from `?next=`: only same-site paths, never an external URL or an auth page. */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next || !isInternalPath(next)) return fallback
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(next)) return fallback
  return next
}

/** Absolute canonical URL for a path on the current origin (used for <link rel="canonical"> and og:url). */
export function absoluteUrl(path: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${path}`
}

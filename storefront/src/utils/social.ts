import type { SiteConfig } from '../types/site'
import { isSafeHref } from './url'

export type SocialKey = keyof SiteConfig['social']

/** A social setting may be a URL, or (WhatsApp) a bare phone number. Empty or unsafe values give null. */
export function socialHref(key: SocialKey, value: string | undefined): string | null {
  const v = value?.trim()
  if (!v) return null
  if (isSafeHref(v) && !v.startsWith('/')) return v
  if (key === 'whatsapp') {
    const digits = v.replace(/\D/g, '')
    return digits.length >= 8 ? `https://wa.me/${digits}` : null
  }
  return null
}

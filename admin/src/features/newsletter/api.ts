import { api, cleanParams, http } from '../../api/client'
import type { PageResponse } from '../../types/api'

export type SubscriberStatus = 'SUBSCRIBED' | 'UNSUBSCRIBED'

export interface Subscriber {
  id: number
  email: string
  status: SubscriberStatus
  subscribedAt: string
  unsubscribedAt?: string
}

export interface SubscriberFilter {
  q?: string
  status?: SubscriberStatus | ''
}

export interface CsvFile {
  blob: Blob
  filename: string
}

export const DEFAULT_CSV_NAME = 'newsletter-subscribers.csv'

/** `attachment; filename="newsletter-subscribers-2026-11-20.csv"` -> the file name, or null. */
export function filenameFromDisposition(header: string | null | undefined): string | null {
  if (!header) return null
  const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)
  if (star) {
    try {
      return decodeURIComponent(star[1].trim())
    } catch {
      /* fall through to the plain form */
    }
  }
  const plain = /filename\s*=\s*"([^"]+)"/i.exec(header) ?? /filename\s*=\s*([^;]+)/i.exec(header)
  return plain ? plain[1].trim() : null
}

/**
 * The export is text, not a JSON envelope. Success bodies stay text; error bodies (always the normal JSON
 * envelope) are parsed so the shared error interceptor can read the real code and message.
 */
function keepTextParseErrors(data: unknown, _headers: unknown, status?: number): unknown {
  if (typeof data === 'string' && status !== undefined && status >= 400) {
    try {
      return JSON.parse(data)
    } catch {
      return data
    }
  }
  return data
}

export const newsletterApi = {
  list: (p: SubscriberFilter & { page: number; size: number }, signal?: AbortSignal) =>
    api.get<PageResponse<Subscriber>>('/admin/newsletter', cleanParams({ q: p.q?.trim(), status: p.status, page: p.page, size: p.size }), signal),

  /**
   * GET /admin/newsletter/export as a file. Goes through the shared axios instance, so the bearer token and the
   * silent refresh on 401 still apply. Respects the status and search filters of the list.
   */
  exportCsv: async (p: SubscriberFilter): Promise<CsvFile> => {
    const res = await http.get<string>('/admin/newsletter/export', {
      params: cleanParams({ q: p.q?.trim(), status: p.status }),
      responseType: 'text',
      transformResponse: [keepTextParseErrors],
    })
    const disposition = res.headers['content-disposition']
    const filename = filenameFromDisposition(typeof disposition === 'string' ? disposition : null) ?? DEFAULT_CSV_NAME
    return { blob: new Blob([res.data], { type: 'text/csv;charset=utf-8' }), filename }
  },
}

/** Save a blob through a temporary link, then release the object URL. */
export function saveBlob(file: CsvFile): void {
  const url = URL.createObjectURL(file.blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoking straight after click() can abort the download in some browsers, so release it a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

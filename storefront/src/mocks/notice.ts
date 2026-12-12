/** Lets a mock handler tell the visitor something a real backend would e-mail (e.g. the password reset link). */
export const NOTICE_EVENT = 'maandhaga:mock-notice'

export interface MockNotice {
  message: string
  href?: string
  linkLabel?: string
}

export function mockNotice(notice: MockNotice): void {
  console.info(`[mock e-mail] ${notice.message}${notice.href ? ` ${notice.href}` : ''}`)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<MockNotice>(NOTICE_EVENT, { detail: notice }))
}

/**
 * The thin "Demo mode: mock data" bar at the very top of the page, before the React root (plain DOM, outside React, so it
 * never touches the app's components and never overlaps its fixed drawers and dialogs). Shows the demo login and coupon codes, can reset the mock database, and surfaces the "e-mails" the
 * mock backend would have sent (the password reset link).
 */
import { DEMO_EMAIL, DEMO_PASSWORD } from './demoAccount'
import { resetDb } from './db'
import { NOTICE_EVENT, type MockNotice } from './notice'
import { COUPONS } from './pricing'

const BAR_HEIGHT = 34

function el<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.style.cssText = css
  if (text !== undefined) node.textContent = text
  return node
}

export function mountDemoBar(): void {
  if (document.getElementById('maandhaga-demo-bar')) return

  const bar = el(
    'div',
    `position:relative;z-index:1;height:${BAR_HEIGHT}px;display:flex;align-items:center;gap:12px;` +
      'padding:0 16px;background:#252525;color:#F5F0E8;font:12px/1.2 system-ui,sans-serif;white-space:nowrap;overflow:hidden',
  )
  bar.id = 'maandhaga-demo-bar'
  bar.setAttribute('role', 'status')

  bar.append(el('strong', 'letter-spacing:.06em;text-transform:uppercase;color:#D8C3B0', 'Demo mode: mock data'))
  const info = el('span', 'overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0')
  const codes = COUPONS.filter((c) => c.active && !c.expiresAt).map((c) => c.code).join(', ')
  info.textContent = `Nothing leaves your browser. Login ${DEMO_EMAIL} / ${DEMO_PASSWORD}. Coupons: ${codes}.`
  bar.append(info)

  const reset = el('button', 'all:unset;cursor:pointer;text-decoration:underline;color:#D8C3B0;flex:none', 'Reset demo data')
  reset.type = 'button'
  reset.addEventListener('click', () => {
    if (!window.confirm('Reset the demo? Your cart, orders, addresses and account changes will be erased.')) return
    resetDb()
    window.location.assign('/')
  })
  bar.append(reset)
  document.body.prepend(bar)

  const toast = el(
    'div',
    `position:fixed;right:16px;bottom:16px;z-index:2147483001;max-width:min(360px,calc(100vw - 32px));display:none;` +
      'padding:12px 14px;background:#F5F0E8;color:#252525;border:1px solid #D8C3B0;font:13px/1.4 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.15)',
  )
  toast.setAttribute('role', 'alert')
  document.body.append(toast)
  let timer: number | undefined
  window.addEventListener(NOTICE_EVENT, (event) => {
    const notice = (event as CustomEvent<MockNotice>).detail
    toast.replaceChildren(el('div', '', notice.message))
    if (notice.href) {
      const a = el('a', 'display:inline-block;margin-top:6px;color:#252525;text-decoration:underline', notice.linkLabel ?? 'Open')
      a.href = notice.href
      toast.append(a)
    }
    const close = el('button', 'all:unset;cursor:pointer;float:right;margin-left:8px;color:#777777', '×')
    close.type = 'button'
    close.setAttribute('aria-label', 'Dismiss')
    close.addEventListener('click', () => (toast.style.display = 'none'))
    toast.prepend(close)
    toast.style.display = 'block'
    window.clearTimeout(timer)
    timer = window.setTimeout(() => (toast.style.display = 'none'), 60_000)
  })
}

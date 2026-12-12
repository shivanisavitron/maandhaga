/**
 * The thin "Demo mode: mock data" bar at the very top of the page (plain DOM, outside React, so it never touches the
 * app's components). Shows the demo logins and can reset the mock database.
 */
import { resetDb } from './db'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demoAccounts'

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
    'position:relative;z-index:2147483000;display:flex;align-items:center;gap:12px;min-height:30px;padding:4px 16px;background:#252525;color:#F5F0E8;' +
      'font:12px/1.3 system-ui,sans-serif;overflow:hidden',
  )
  bar.id = 'maandhaga-demo-bar'
  bar.setAttribute('role', 'status')
  bar.append(el('strong', 'letter-spacing:.06em;text-transform:uppercase;color:#D8C3B0;white-space:nowrap', 'Demo mode: mock data'))
  const info = el('span', 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap')
  info.textContent = `Nothing leaves your browser. ${DEMO_ACCOUNTS.map((a) => `${a.email} (${a.label})`).join(' or ')}, password ${DEMO_PASSWORD}.`
  info.title = info.textContent
  bar.append(info)
  const reset = el('button', 'all:unset;cursor:pointer;text-decoration:underline;color:#D8C3B0;flex:none;white-space:nowrap', 'Reset demo data')
  reset.type = 'button'
  reset.addEventListener('click', () => {
    if (!window.confirm('Reset the demo? Every change you made (products, orders, settings, uploads) is erased and you are signed out.')) return
    resetDb()
    window.location.assign('/login')
  })
  bar.append(reset)
  document.body.prepend(bar)
}

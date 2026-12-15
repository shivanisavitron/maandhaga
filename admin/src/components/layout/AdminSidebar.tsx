import clsx from 'clsx'
import { useEffect, useRef, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { allNavItems } from '../../app/nav'
import { visibleNav, type NavItem } from '../../app/navTypes'
import { useAppSelector } from '../../app/hooks'
import { Icon } from '../common/Icon'

interface SidebarNavProps {
  /** Icon-only rendering (desktop collapsed). */
  collapsed?: boolean
  items?: NavItem[]
  onNavigate?: () => void
}

/** Navigation built from the per-feature `nav.ts` items, filtered by the signed-in user's role. */
export function SidebarNav({ collapsed = false, items = allNavItems, onNavigate }: SidebarNavProps) {
  const user = useAppSelector((s) => s.auth.user)
  const groups = visibleNav(items, user)
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-3">
      {groups.map((g) => (
        <div key={g.id} className="mb-4">
          <p className={clsx('px-3 pb-1.5 text-[11px] font-medium uppercase tracking-widest text-muted', collapsed && 'sr-only')}>{g.label}</p>
          {collapsed ? <div className="mx-3 mb-2 h-px bg-nude/50" aria-hidden="true" /> : null}
          <ul className="space-y-0.5">
            {g.items.map((item) => (
              <li key={item.id}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition-colors duration-150',
                      isActive ? 'bg-beige font-medium text-charcoal' : 'text-muted hover:bg-beige/60 hover:text-charcoal',
                      collapsed && 'justify-center px-0',
                    )
                  }
                >
                  <Icon name={item.icon} size={18} className="shrink-0" />
                  <span className={clsx(collapsed && 'sr-only')}>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export function SidebarBrand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={clsx('flex h-16 shrink-0 items-center border-b border-nude/50 px-5', collapsed && 'justify-center px-0')}>
      <img src="/favicon.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0" />
      {collapsed ? null : <span className="ml-3 font-serif text-xl tracking-[0.3em] text-charcoal">MAANDHAGA</span>}
    </div>
  )
}

/** Slide-in navigation for small screens: takes focus when opened, keeps Tab inside, gives focus back when closed. */
function MobileDrawer({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('a[href]')?.focus()
    return () => previous?.focus?.()
  }, [])
  function trapTab(e: React.KeyboardEvent) {
    if (e.key !== 'Tab' || !ref.current) return
    const nodes = Array.from(ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'))
    if (nodes.length === 0) return
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  return (
    <aside ref={ref} role="dialog" aria-modal="true" aria-label="Navigation" onKeyDown={trapTab} className="relative flex h-full w-72 max-w-[85vw] flex-col bg-brand-white shadow-xl">
      {children}
    </aside>
  )
}

interface AdminSidebarProps {
  collapsed: boolean
  mobileOpen: boolean
  onCloseMobile: () => void
  items?: NavItem[]
}

/** Fixed sidebar on large screens (collapsible), slide-in drawer on small ones. */
export function AdminSidebar({ collapsed, mobileOpen, onCloseMobile, items }: AdminSidebarProps) {
  return (
    <>
      <aside
        aria-label="Sidebar"
        className={clsx(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-nude/50 bg-brand-white transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarBrand collapsed={collapsed} />
        <SidebarNav collapsed={collapsed} items={items} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="absolute inset-0 bg-charcoal/40" aria-hidden="true" onClick={onCloseMobile} />
          <MobileDrawer>
            <SidebarBrand />
            <SidebarNav items={items} onNavigate={onCloseMobile} />
          </MobileDrawer>
        </div>
      ) : null}
    </>
  )
}

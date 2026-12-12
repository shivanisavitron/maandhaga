import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { Spinner } from '../common/ui'
import { AdminSidebar } from './AdminSidebar'
import { Breadcrumbs } from './Breadcrumbs'
import { UserMenu } from './UserMenu'

const COLLAPSE_KEY = 'maandhaga.admin.sidebarCollapsed'

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

/** Shell of every signed-in screen: sidebar, top bar with user menu, breadcrumbs and the routed page. */
export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  // The drawer is open for the page it was opened on, so navigating anywhere closes it without an effect.
  const { pathname } = useLocation()
  const [drawerPath, setDrawerPath] = useState<string | null>(null)
  const mobileOpen = drawerPath === pathname
  const setMobileOpen = (open: boolean) => setDrawerPath(open ? pathname : null)

  useEffect(() => {
    if (!mobileOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawerPath(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  function toggleCollapsed() {
    const next = !collapsed
    setCollapsed(next)
    try {
      window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
    } catch {
      // The preference is only a convenience.
    }
  }

  return (
    <div className="min-h-screen bg-beige/30 lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-sm focus:bg-charcoal focus:px-3 focus:py-2 focus:text-sm focus:text-brand-white">
        Skip to content
      </a>
      <AdminSidebar collapsed={collapsed} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-nude/50 bg-brand-white px-4 sm:px-6">
          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="inline-flex size-9 items-center justify-center rounded-sm text-charcoal transition-colors hover:bg-beige lg:hidden"
          >
            <Icon name="menu" />
          </button>
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
            onClick={toggleCollapsed}
            className="hidden size-9 items-center justify-center rounded-sm text-charcoal transition-colors hover:bg-beige lg:inline-flex"
          >
            <Icon name="panel" />
          </button>
          <span className="font-serif text-lg tracking-[0.25em] text-charcoal lg:hidden">MAANDHAGA</span>
          <div className="ml-auto">
            <UserMenu />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
          <Breadcrumbs />
          <Suspense fallback={<Spinner />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

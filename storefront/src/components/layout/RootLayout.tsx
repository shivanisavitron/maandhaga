import { useEffect, useRef } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import CartDrawer from '../../features/cart/CartDrawer'
import { useCartBootstrap } from '../../features/cart/hooks'
import { useWishlistBootstrap } from '../../features/wishlist/hooks'
import { AnnouncementBar } from './AnnouncementBar'
import { CartDrawerProvider } from './CartDrawerProvider'
import { Footer } from './Footer'
import { Navbar } from './Navbar'

/** Shell of every storefront page: announcement bar, header, `<main>`, footer, cart drawer. */
export function RootLayout() {
  useCartBootstrap()
  useWishlistBootstrap()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const first = useRef(true)

  // Move focus to the page content after a client-side navigation (keyboard and screen-reader users).
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <CartDrawerProvider>
      <a
        href="#main"
        className="fixed left-4 top-4 z-[60] -translate-y-20 bg-charcoal px-4 py-2 text-sm text-brand-white focus:translate-y-0"
      >
        Skip to content
      </a>
      <AnnouncementBar />
      <Navbar />
      <main id="main" ref={mainRef} tabIndex={-1} className="min-h-[60vh] outline-none">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer />
      <ScrollRestoration />
    </CartDrawerProvider>
  )
}

/** Shown by the router while the very first lazy chunk loads. */
export function InitialFallback() {
  return (
    <div role="status" aria-label="Loading" className="flex min-h-screen items-center justify-center">
      <span className="font-serif text-2xl tracking-[0.3em] text-charcoal">MAANDHAGA</span>
    </div>
  )
}

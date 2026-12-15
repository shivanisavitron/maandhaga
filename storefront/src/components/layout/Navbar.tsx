import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { useSiteConfig } from '../../app/siteConfigContext'
import { logout, selectIsAuthenticated } from '../../features/auth/slice'
import { selectCartItemCount } from '../../features/cart/slice'
import { selectWishlistCount } from '../../features/wishlist/slice'
import { cn } from '../../utils/cn'
import { mediaUrl } from '../../utils/url'
import { BagIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from '../common/icons'
import { SmartLink } from '../common/SmartLink'
import { useCartDrawer } from './cartDrawer'
import { MobileMenu } from './MobileMenu'
import { SearchBar } from './SearchBar'

const iconButton = 'relative flex h-10 w-10 items-center justify-center text-charcoal transition-colors duration-200 hover:text-muted'

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden="true"
      className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-charcoal px-1 text-[0.625rem] leading-none text-brand-white"
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

/** Account entry: a link to the login page for guests, a small menu (account, orders, sign out) when signed in. */
function AccountMenu() {
  const dispatch = useAppDispatch()
  const authenticated = useAppSelector(selectIsAuthenticated)
  const name = useAppSelector((s) => s.auth.user?.name)
  const location = useLocation()
  // The menu is open only for the location it was opened on, so any navigation closes it.
  const [openKey, setOpenKey] = useState<string | null>(null)
  const open = openKey === location.key
  const setOpen = (value: boolean) => setOpenKey(value ? location.key : null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpenKey(null)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenKey(null)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!authenticated) {
    return (
      <Link to="/login" aria-label="Sign in" className={iconButton}>
        <UserIcon />
      </Link>
    )
  }
  const itemClass = 'block w-full px-4 py-2.5 text-left text-sm text-charcoal hover:bg-beige'
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="My account"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={iconButton}
      >
        <UserIcon />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-56 border border-nude bg-brand-white py-1 shadow-lg">
          {name ? <p className="px-4 py-2 text-xs uppercase tracking-[0.14em] text-muted">Hello, {name.split(' ')[0]}</p> : null}
          <Link role="menuitem" to="/account" className={itemClass}>
            My account
          </Link>
          <Link role="menuitem" to="/account/orders" className={itemClass}>
            My orders
          </Link>
          <button role="menuitem" type="button" className={itemClass} onClick={() => void dispatch(logout())}>
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function Navbar() {
  const { config } = useSiteConfig()
  const cartCount = useAppSelector(selectCartItemCount)
  const wishlistCount = useAppSelector(selectWishlistCount)
  const drawer = useCartDrawer()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  // The mobile search row is open only for the location it was opened on, so any navigation closes it.
  const [searchKey, setSearchKey] = useState<string | null>(null)
  const searchOpen = searchKey === location.key
  const setSearchOpen = (value: boolean) => setSearchKey(value ? location.key : null)
  const logo = mediaUrl(config.brand.logoUrl)
  const menu = config.menus.HEADER.length > 0 ? config.menus.HEADER : [{ label: 'Shop', url: '/shop', openInNewTab: false }]


  return (
    <header className="sticky top-0 z-40 border-b border-nude/60 bg-brand-white">
      <div className="container-page flex h-20 items-center gap-2 lg:h-28 lg:gap-8">
        <button type="button" className={cn(iconButton, 'lg:hidden')} aria-label="Open menu" onClick={() => setMenuOpen(true)}>
          <MenuIcon />
        </button>

        <Link to="/" className="flex shrink-0 items-center" aria-label={`${config.brand.name} home`}>
          {logo ? (
            <img src={logo} alt={config.brand.name} width={80} height={102} className="h-16 w-auto lg:h-24" />
          ) : (
            <span className="font-serif text-2xl tracking-[0.3em] text-charcoal lg:text-3xl">{config.brand.name}</span>
          )}
        </Link>

        <nav aria-label="Main" className="hidden flex-1 lg:block">
          <ul className="flex items-center justify-center gap-8">
            {menu.map((item) => (
              <li key={`${item.label}-${item.url}`}>
                {item.url.startsWith('/') && !item.openInNewTab && !item.url.includes('?') ? (
                  <NavLink
                    to={item.url}
                    end={item.url === '/'}
                    className={({ isActive }) =>
                      cn(
                        'text-xs uppercase tracking-[0.18em] text-charcoal transition-colors duration-200 hover:text-muted',
                        isActive && 'underline underline-offset-8',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                ) : (
                  <SmartLink
                    to={item.url}
                    openInNewTab={item.openInNewTab}
                    className="text-xs uppercase tracking-[0.18em] text-charcoal transition-colors duration-200 hover:text-muted"
                  >
                    {item.label}
                  </SmartLink>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center lg:ml-0">
          <SearchBar className="mr-3 hidden w-64 xl:block" />
          <button
            type="button"
            className={cn(iconButton, 'xl:hidden')}
            aria-label={searchOpen ? 'Close search' : 'Search'}
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen(!searchOpen)}
          >
            <SearchIcon />
          </button>
          <AccountMenu />
          <Link to="/wishlist" className={iconButton} aria-label={wishlistCount > 0 ? `Wishlist, ${wishlistCount} items` : 'Wishlist'}>
            <HeartIcon />
            <CountBadge count={wishlistCount} />
          </Link>
          <button
            type="button"
            className={iconButton}
            aria-label={cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag'}
            aria-haspopup="dialog"
            onClick={drawer.open}
          >
            <BagIcon />
            <CountBadge count={cartCount} />
          </button>
        </div>
      </div>

      {searchOpen ? (
        <div className="border-t border-nude/60 bg-brand-white xl:hidden">
          <div className="container-page py-3">
            <SearchBar autoFocus onNavigate={() => setSearchOpen(false)} />
          </div>
        </div>
      ) : null}

      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  )
}

import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { cn } from '../../utils/cn'
import { logout } from '../auth/slice'

const LINKS = [
  { to: '/account', label: 'Profile', end: true },
  { to: '/account/addresses', label: 'Addresses', end: false },
  { to: '/account/orders', label: 'Orders', end: false },
  { to: '/account/returns', label: 'Returns', end: false },
  { to: '/wishlist', label: 'Wishlist', end: false },
] as const

const itemClass = 'block whitespace-nowrap border-b border-transparent py-2 text-sm transition-colors duration-200 hover:text-charcoal lg:border-b-0 lg:py-2.5'

/** Shell of every signed-in account page: greeting, side navigation (a scrollable row on phones) and sign out. */
export default function AccountLayout() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const name = useAppSelector((s) => s.auth.user?.name)

  const signOut = async () => {
    await dispatch(logout())
    navigate('/', { replace: true })
  }

  return (
    <div className="container-page py-10 lg:py-16">
      <header className="mb-8 lg:mb-12">
        <h1 className="font-serif text-4xl text-charcoal lg:text-5xl">My account</h1>
        {name ? <p className="mt-2 text-sm text-muted">Signed in as {name}</p> : null}
      </header>
      <div className="grid gap-8 lg:grid-cols-[14rem_1fr] lg:gap-16">
        <nav aria-label="Account" className="lg:sticky lg:top-28 lg:self-start">
          <ul className="-mx-5 flex gap-6 overflow-x-auto border-b border-nude/60 px-5 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:border-b-0 lg:px-0">
            {LINKS.map((l) => (
              <li key={l.to} className="shrink-0">
                <NavLink
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) => cn(itemClass, isActive ? 'border-charcoal font-medium text-charcoal' : 'text-muted')}
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
            <li className="shrink-0 lg:pt-4">
              <button type="button" onClick={() => void signOut()} className={cn(itemClass, 'text-muted lg:w-full lg:text-left')}>
                Sign out
              </button>
            </li>
          </ul>
        </nav>
        <div id="account-content" className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

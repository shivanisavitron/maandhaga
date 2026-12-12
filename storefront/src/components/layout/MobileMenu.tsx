import { Link } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { useSiteConfig } from '../../app/siteConfigContext'
import { logout, selectIsAuthenticated } from '../../features/auth/slice'
import { Drawer } from '../common/Drawer'
import { SmartLink } from '../common/SmartLink'

const row = 'block w-full border-b border-nude/60 px-5 py-4 text-left text-sm uppercase tracking-[0.16em] text-charcoal hover:bg-beige'

export function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { config } = useSiteConfig()
  const dispatch = useAppDispatch()
  const authenticated = useAppSelector(selectIsAuthenticated)
  const menu = config.menus.HEADER.length > 0 ? config.menus.HEADER : [{ label: 'Shop', url: '/shop', openInNewTab: false }]

  return (
    <Drawer open={open} onClose={onClose} title="Menu" side="left">
      <nav aria-label="Mobile">
        <ul>
          {menu.map((item) => (
            <li key={`${item.label}-${item.url}`}>
              <SmartLink to={item.url} openInNewTab={item.openInNewTab} className={row} onClick={onClose}>
                {item.label}
              </SmartLink>
            </li>
          ))}
        </ul>
        <ul className="mt-6">
          {authenticated ? (
            <>
              <li>
                <Link to="/account" className={row} onClick={onClose}>
                  My account
                </Link>
              </li>
              <li>
                <Link to="/account/orders" className={row} onClick={onClose}>
                  My orders
                </Link>
              </li>
              <li>
                <Link to="/wishlist" className={row} onClick={onClose}>
                  Wishlist
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  className={row}
                  onClick={() => {
                    onClose()
                    void dispatch(logout())
                  }}
                >
                  Sign out
                </button>
              </li>
            </>
          ) : (
            <>
              <li>
                <Link to="/login" className={row} onClick={onClose}>
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/register" className={row} onClick={onClose}>
                  Create account
                </Link>
              </li>
            </>
          )}
        </ul>
      </nav>
    </Drawer>
  )
}

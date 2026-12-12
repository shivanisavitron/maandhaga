import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { useSiteConfig } from '../../app/siteConfigContext'
import { Drawer } from '../../components/common/Drawer'
import { ErrorBanner } from '../../components/common/feedback'
import { useCartDrawer } from '../../components/layout/cartDrawer'
import { formatMoney } from '../../utils/formatMoney'
import { CartLine } from './components/CartLine'
import { CartNotices } from './components/CartNotices'
import { FreeShippingProgress } from './components/FreeShippingProgress'
import { cartBlocksCheckout, toLineModels } from './cartLogic'
import { useCartActions, useRefreshCart } from './hooks'
import { cartActions } from './slice'

/**
 * The cart drawer (bag icon in the Navbar). Contract: default export, no props, open state from `useCartDrawer()`.
 * Signed in: server lines with quantity steppers, remove, the server's subtotal / discount and free-shipping progress.
 * Guest: the stored lines (editable) and a prompt to sign in; no total is shown for guests because prices are only
 * authoritative on the server.
 */
export default function CartDrawer() {
  const dispatch = useAppDispatch()
  const { isOpen, close } = useCartDrawer()
  const { config } = useSiteConfig()
  const authenticated = useAppSelector((s) => s.auth.status === 'authenticated')
  const cart = useAppSelector((s) => s.cart.cart)
  const guest = useAppSelector((s) => s.cart.guest)
  const status = useAppSelector((s) => s.cart.status)
  const error = useAppSelector((s) => s.cart.error)
  const lastAdded = useAppSelector((s) => s.cart.lastAddedVariantId)
  const refresh = useRefreshCart()
  const { updateQuantity, removeLine, pendingKey, error: actionError } = useCartActions()

  const lines = toLineModels(authenticated, cart, guest)
  const summary = cart?.summary

  // The "added" confirmation belongs to one opening of the drawer.
  useEffect(() => {
    if (!isOpen) dispatch(cartActions.addedDismissed())
  }, [isOpen, dispatch])

  const addedLine = lastAdded !== null ? lines.find((l) => l.variantId === lastAdded) : undefined

  return (
    <Drawer open={isOpen} onClose={close} title="Your bag">
      <div className="flex min-h-full flex-col px-5 py-4">
        {authenticated && error ? <ErrorBanner message={error} onRetry={() => void refresh()} className="mb-4" /> : null}
        {actionError ? <ErrorBanner message={actionError} className="mb-4" /> : null}
        <CartNotices className="mb-4" />
        {addedLine ? (
          <p role="status" className="mb-2 border border-nude bg-beige px-3 py-2 text-xs text-charcoal">
            Added to bag
          </p>
        ) : null}

        {authenticated && status === 'loading' && !cart ? (
          <p role="status" className="py-10 text-center text-sm text-muted">
            Loading your bag...
          </p>
        ) : lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <p className="font-serif text-2xl text-charcoal">Your bag is empty</p>
            <p className="mt-2 text-sm text-muted">Pieces you add will wait for you here.</p>
            <Link to="/shop" onClick={close} className="btn btn-outline mt-8">
              Continue shopping
            </Link>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-nude/60">
              {lines.map((line) => (
                <CartLine
                  key={line.key}
                  line={line}
                  compact
                  pending={pendingKey === line.key}
                  highlighted={line.variantId === lastAdded}
                  onQuantity={(q) => void updateQuantity(line, q)}
                  onRemove={() => void removeLine(line)}
                  onNavigate={close}
                />
              ))}
            </ul>

            <div className="mt-auto border-t border-nude pt-4">
              {authenticated && summary ? (
                <>
                  <FreeShippingProgress summary={summary} />
                  <dl className="mt-4 flex items-center justify-between text-sm">
                    <dt className="uppercase tracking-[0.14em] text-charcoal">Subtotal</dt>
                    <dd className="text-charcoal">{formatMoney(summary.subtotal)}</dd>
                  </dl>
                  <p className="mt-2 text-xs text-muted">Shipping and taxes are shown at checkout.</p>
                </>
              ) : (
                <p className="text-xs text-muted">
                  {config.business.shipping.freeThreshold > 0
                    ? `Free shipping on orders above ${formatMoney(config.business.shipping.freeThreshold, { compact: true })}. `
                    : ''}
                  <Link to="/login?next=%2Fcart" onClick={close} className="text-charcoal underline underline-offset-4">
                    Sign in
                  </Link>{' '}
                  to see your total and check out.
                </p>
              )}
              <div className="mt-5 flex flex-col gap-3">
                <Link to="/cart" onClick={close} className="btn btn-primary">
                  View bag
                </Link>
                {authenticated && cartBlocksCheckout(cart) ? (
                  <span aria-disabled="true" className="btn btn-outline">
                    {summary?.hasIssues ? 'Review your bag to continue' : 'Checkout'}
                  </span>
                ) : (
                  <Link to="/checkout" onClick={close} className="btn btn-outline">
                    Checkout
                  </Link>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Drawer>
  )
}

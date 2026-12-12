import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAppSelector } from '../../../app/hooks'
import { useSiteConfig } from '../../../app/siteConfigContext'
import { EmptyState, ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { formatMoney } from '../../../utils/formatMoney'
import { cartBlocksCheckout, toLineModels } from '../cartLogic'
import { CartLine } from '../components/CartLine'
import { CartNotices } from '../components/CartNotices'
import { CouponForm } from '../components/CouponForm'
import { FreeShippingProgress } from '../components/FreeShippingProgress'
import { PriceBreakdown } from '../components/PriceBreakdown'
import { useCartActions, useRefreshCart } from '../hooks'

function CartSkeleton() {
  return (
    <div role="status" aria-label="Loading your bag" className="grid gap-12 lg:grid-cols-[1fr_24rem]">
      <div className="space-y-6">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-4">
            <Skeleton className="h-40 w-32" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-9 w-28" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  )
}

export default function CartPage() {
  const { config } = useSiteConfig()
  const authenticated = useAppSelector((s) => s.auth.status === 'authenticated')
  const cart = useAppSelector((s) => s.cart.cart)
  const guest = useAppSelector((s) => s.cart.guest)
  const status = useAppSelector((s) => s.cart.status)
  const error = useAppSelector((s) => s.cart.error)
  const refresh = useRefreshCart()
  const { updateQuantity, removeLine, pendingKey, error: actionError } = useCartActions()

  // Fresh prices and stock whenever the page opens.
  useEffect(() => {
    void refresh()
  }, [refresh])

  const lines = toLineModels(authenticated, cart, guest)
  const summary = cart?.summary
  const loading = authenticated && !cart && status !== 'error'

  let body
  if (loading) {
    body = <CartSkeleton />
  } else if (authenticated && !cart) {
    body = <ErrorBanner message={error ?? 'Could not load your bag.'} onRetry={() => void refresh()} />
  } else if (lines.length === 0) {
    body = <EmptyState title="Your bag is empty" message="Pieces you add will wait for you here." action={{ label: 'Continue shopping', to: '/shop' }} />
  } else {
    body = (
      <div className="grid gap-12 lg:grid-cols-[1fr_24rem] lg:items-start">
        <section aria-label="Items in your bag">
          {authenticated && error ? <ErrorBanner message={error} onRetry={() => void refresh()} className="mb-4" /> : null}
          {actionError ? <ErrorBanner message={actionError} className="mb-4" /> : null}
          <ul className="divide-y divide-nude/60 border-y border-nude/60">
            {lines.map((line) => (
              <CartLine
                key={line.key}
                line={line}
                pending={pendingKey === line.key}
                onQuantity={(q) => void updateQuantity(line, q)}
                onRemove={() => void removeLine(line)}
              />
            ))}
          </ul>
          <Link to="/shop" className="mt-6 inline-block text-sm text-charcoal underline underline-offset-4">
            Continue shopping
          </Link>
        </section>

        <aside aria-label="Order summary" className="space-y-6 bg-beige/50 p-6 lg:sticky lg:top-28">
          <h2 className="font-serif text-2xl text-charcoal">Order summary</h2>
          {authenticated && summary ? (
            <>
              <FreeShippingProgress summary={summary} />
              <CouponForm />
              <PriceBreakdown
                subtotal={summary.subtotal}
                discount={summary.discount}
                shipping={summary.shipping}
                total={summary.total}
                taxIncluded={summary.taxIncluded}
                couponCode={summary.coupon?.valid ? summary.coupon.code : undefined}
              />
              {summary.hasIssues ? (
                <p role="alert" className="text-sm text-danger">
                  Some items need your attention before you can check out. Adjust or remove them above.
                </p>
              ) : null}
              {cartBlocksCheckout(cart) ? (
                <span aria-disabled="true" className="btn btn-primary w-full">
                  Proceed to checkout
                </span>
              ) : (
                <Link to="/checkout" className="btn btn-primary w-full">
                  Proceed to checkout
                </Link>
              )}
              <p className="text-xs text-muted">Shipping and cash on delivery charges are confirmed at checkout.</p>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                Sign in to see your total, apply a coupon and check out.
                {config.business.shipping.freeThreshold > 0
                  ? ` Free shipping on orders above ${formatMoney(config.business.shipping.freeThreshold, { compact: true })}.`
                  : ''}
              </p>
              <div className="flex flex-col gap-3">
                <Link to="/login?next=%2Fcart" className="btn btn-primary w-full">
                  Sign in to check out
                </Link>
                <Link to="/register?next=%2Fcart" className="btn btn-outline w-full">
                  Create an account
                </Link>
              </div>
              <p className="text-xs text-muted">Your bag is saved on this device and joins your account when you sign in.</p>
            </>
          )}
        </aside>
      </div>
    )
  }

  return (
    <div className="container-page py-10 lg:py-14">
      <Seo title="Your bag" path="/cart" noindex />
      <h1 className="mb-8 font-serif text-4xl text-charcoal lg:text-5xl">Your bag</h1>
      <CartNotices className="mb-6" />
      {body}
    </div>
  )
}

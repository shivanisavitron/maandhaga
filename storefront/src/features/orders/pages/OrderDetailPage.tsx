import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '../../../api/client'
import { useAppSelector } from '../../../app/hooks'
import { useSiteConfig } from '../../../app/siteConfigContext'
import { EmptyState, ErrorBanner, Skeleton, SuccessBanner } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { formatMoney } from '../../../utils/formatMoney'
import { formatAddressLines } from '../../checkout/addressFormat'
import { ordersApi } from '../api'
import { CancelOrderDialog } from '../components/CancelOrderDialog'
import { OrderTimeline } from '../components/OrderTimeline'
import { StatusBadge } from '../components/StatusBadge'
import { Thumb } from '../components/Thumb'
import { formatDate, formatDateTime, variantLabel } from '../format'
import { canRequestReturn, canReview, orderStatusLabel, orderStatusTone, paymentLabel, paymentMethodLabel } from '../status'
import type { OrderDetail } from '../types'

function Loading() {
  return (
    <div role="status" aria-label="Loading your order" className="space-y-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-72 w-full" />
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'border-t border-nude pt-3 text-base font-medium text-charcoal' : 'text-muted'}`}>
      <dt>{label}</dt>
      <dd className={strong ? '' : 'text-charcoal'}>{value}</dd>
    </div>
  )
}

/** One order: items, status timeline with courier link, address, payment, totals, cancel and return actions. */
export default function OrderDetailPage() {
  const { orderNumber = '' } = useParams()
  const { config } = useSiteConfig()
  const reviewed = useAppSelector((s) => s.reviews.reviewedProductIds)
  const order = useAsync((signal) => ordersApi.get(orderNumber, signal), [orderNumber])
  const tracking = useAsync((signal) => ordersApi.tracking(orderNumber, signal), [orderNumber])
  const [cancelled, setCancelled] = useState<OrderDetail | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const current = cancelled && cancelled.orderNumber === orderNumber ? cancelled : order.data

  const onCancelled = (updated: OrderDetail) => {
    setCancelled(updated)
    setDialogOpen(false)
    tracking.reload()
  }
  const onNotAllowed = () => {
    setCancelled(null)
    order.reload()
    tracking.reload()
  }

  let body
  if (order.error && !current) {
    body =
      order.error instanceof ApiError && order.error.code === 'ORDER_NOT_FOUND' ? (
        <EmptyState title="We could not find that order" message="Check the order number, or look in your orders." action={{ label: 'View my orders', to: '/account/orders' }} />
      ) : (
        <ErrorBanner message={order.error.message} onRetry={order.reload} />
      )
  } else if (!current) {
    body = <Loading />
  } else {
    const o = current
    const address = o.shippingAddress
    const windowDays = config.business.returns.windowDays
    const returnable = canRequestReturn(o.status)
    body = (
      <>
        <header>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-serif text-3xl text-charcoal lg:text-4xl">Order {o.orderNumber}</h2>
            <StatusBadge label={orderStatusLabel(o.status)} tone={orderStatusTone(o.status)} />
          </div>
          <p className="mt-2 text-sm text-muted">
            Placed on <time dateTime={o.placedAt}>{formatDateTime(o.placedAt)}</time>
            {o.deliveredAt ? (
              <>
                {' '}
                &middot; Delivered on <time dateTime={o.deliveredAt}>{formatDate(o.deliveredAt)}</time>
              </>
            ) : null}
          </p>
        </header>

        <div className="mt-6 space-y-4" aria-live="polite">
          {cancelled ? <SuccessBanner>Your order has been cancelled.</SuccessBanner> : null}
          {o.status === 'CANCELLED' && o.cancelReason ? <p className="text-sm text-muted">Reason: {o.cancelReason}</p> : null}
        </div>

        {o.canCancel || returnable ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {o.canCancel ? (
              <button type="button" className="btn btn-outline" onClick={() => setDialogOpen(true)}>
                Cancel order
              </button>
            ) : null}
            {returnable ? (
              <Link to={`/account/orders/${encodeURIComponent(o.orderNumber)}/return`} className="btn btn-outline">
                Return or exchange
              </Link>
            ) : null}
            {returnable ? <p className="text-xs text-muted">Returns are accepted within {windowDays} days of delivery.</p> : null}
          </div>
        ) : null}

        <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div className="space-y-12">
            <section aria-labelledby="items-heading">
              <h3 id="items-heading" className="font-serif text-2xl text-charcoal">
                Items
              </h3>
              <ul className="mt-5 divide-y divide-nude/60 border-y border-nude/60">
                {o.items.map((item) => (
                  <li key={item.id} className="flex gap-4 py-5">
                    <Thumb src={item.imageUrl} className="h-28 w-20" />
                    <div className="min-w-0 flex-1 text-sm">
                      <Link to={`/product/${encodeURIComponent(item.productSlug)}`} className="font-medium text-charcoal hover:underline hover:underline-offset-4">
                        {item.productName}
                      </Link>
                      <p className="mt-1 text-muted">{variantLabel(item)}</p>
                      <p className="mt-1 text-muted">
                        {formatMoney(item.unitPrice)} &times; {item.quantity}
                      </p>
                      {canReview(o.status) ? (
                        reviewed.includes(item.productId) ? (
                          <p className="mt-3 text-xs uppercase tracking-[0.14em] text-muted">Review submitted</p>
                        ) : (
                          <Link
                            to={`/account/orders/${encodeURIComponent(o.orderNumber)}/review/${item.id}`}
                            className="mt-3 inline-block text-charcoal underline underline-offset-4 hover:no-underline"
                            aria-label={`Write a review for ${item.productName}`}
                          >
                            Write a review
                          </Link>
                        )
                      ) : null}
                    </div>
                    <p className="text-sm font-medium text-charcoal">{formatMoney(item.lineTotal)}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="tracking-heading">
              <h3 id="tracking-heading" className="font-serif text-2xl text-charcoal">
                Tracking
              </h3>
              <div className="mt-5">
                {tracking.error ? (
                  <ErrorBanner message={tracking.error.message} onRetry={tracking.reload} />
                ) : tracking.loading && !tracking.data ? (
                  <div role="status" aria-label="Loading tracking" className="space-y-3">
                    <Skeleton className="h-6 w-1/2" />
                    <Skeleton className="h-6 w-2/3" />
                  </div>
                ) : tracking.data ? (
                  <OrderTimeline tracking={tracking.data} />
                ) : null}
              </div>
            </section>
          </div>

          <aside className="space-y-8 bg-beige/50 p-6 text-sm lg:p-8" aria-label="Order summary">
            <section aria-labelledby="summary-heading">
              <h3 id="summary-heading" className="font-serif text-2xl text-charcoal">
                Summary
              </h3>
              <dl className="mt-4 space-y-2">
                <Row label="Subtotal" value={formatMoney(o.subtotal)} />
                {o.discount > 0 ? <Row label={o.couponCode ? `Discount (${o.couponCode})` : 'Discount'} value={`- ${formatMoney(o.discount)}`} /> : null}
                <Row label="Shipping" value={o.shipping > 0 ? formatMoney(o.shipping) : 'Free'} />
                {o.codFee > 0 ? <Row label="Cash on delivery fee" value={formatMoney(o.codFee)} /> : null}
                <Row label="Total" value={formatMoney(o.total)} strong />
              </dl>
              {o.taxIncluded > 0 ? <p className="mt-3 text-xs text-muted">Includes {formatMoney(o.taxIncluded)} GST.</p> : null}
            </section>

            <section aria-labelledby="address-heading">
              <h3 id="address-heading" className="font-serif text-2xl text-charcoal">
                Delivery address
              </h3>
              <address className="mt-3 not-italic text-muted">
                <span className="block font-medium text-charcoal">{address.fullName}</span>
                {formatAddressLines(address)}
                <span className="mt-1 block">Mobile {address.phone}</span>
              </address>
            </section>

            <section aria-labelledby="payment-heading">
              <h3 id="payment-heading" className="font-serif text-2xl text-charcoal">
                Payment
              </h3>
              <p className="mt-3 text-muted">
                {paymentMethodLabel(o.paymentMethod)}
                <span className="block text-charcoal">{paymentLabel(o.paymentStatus, o.status)}</span>
              </p>
            </section>

            {o.customerNote ? (
              <section aria-labelledby="note-heading">
                <h3 id="note-heading" className="font-serif text-2xl text-charcoal">
                  Your note
                </h3>
                <p className="mt-3 text-muted">{o.customerNote}</p>
              </section>
            ) : null}
          </aside>
        </div>

        <CancelOrderDialog orderNumber={o.orderNumber} open={dialogOpen} onClose={() => setDialogOpen(false)} onCancelled={onCancelled} onNotAllowed={onNotAllowed} />
      </>
    )
  }

  return (
    <>
      <Seo title={`Order ${orderNumber}`} noindex />
      <Link to="/account/orders" className="mb-6 inline-block text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
        &larr; All orders
      </Link>
      {body}
    </>
  )
}

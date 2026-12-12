import { Link, useLocation, useParams } from 'react-router-dom'
import { errorMessage } from '../../../api/errors'
import { useAppSelector } from '../../../app/hooks'
import { EmptyState, ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import type { Order } from '../../../types/checkout'
import { formatMoney } from '../../../utils/formatMoney'
import { checkoutApi } from '../api'
import { OrderSummary } from '../components/OrderSummary'
import { fromOrder } from '../summaryModel'

const placedFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

function placedAt(iso: string): string | null {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : placedFormat.format(d)
}

function Loading() {
  return (
    <div role="status" aria-label="Loading your order" className="mx-auto max-w-3xl space-y-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

/**
 * Order confirmation. The order comes from the router state / the checkout slice right after placing it; on a reload or
 * a shared link it is fetched with `GET /orders/{orderNumber}` (a customer only ever sees their own order).
 */
export default function OrderConfirmationPage() {
  const { orderNumber = '' } = useParams()
  const location = useLocation()
  const lastOrder = useAppSelector((s) => s.checkout.lastOrder)
  const stateOrder = (location.state as { order?: Order } | null)?.order
  const known = [stateOrder, lastOrder].find((o): o is Order => o?.orderNumber === orderNumber) ?? null

  const fetched = useAsync(
    (signal) => (known ? Promise.resolve(null) : checkoutApi.order(orderNumber, signal)),
    [orderNumber, known === null],
  )
  const order = known ?? fetched.data

  let body
  if (!order && fetched.error) {
    body =
      fetched.error.code === 'ORDER_NOT_FOUND' ? (
        <EmptyState title="We could not find that order" message="Check the order number, or look in your orders." action={{ label: 'View my orders', to: '/account/orders' }} />
      ) : (
        <div className="mx-auto max-w-3xl">
          <ErrorBanner message={errorMessage(fetched.error, 'Could not load your order.')} onRetry={fetched.reload} />
        </div>
      )
  } else if (!order) {
    body = <Loading />
  } else {
    const when = placedAt(order.placedAt)
    const address = order.shippingAddress
    body = (
      <div className="mx-auto max-w-5xl">
        <header className="text-center">
          <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center border border-charcoal font-serif text-2xl text-charcoal">
            &#10003;
          </span>
          <h1 className="mt-6 font-serif text-4xl text-charcoal lg:text-5xl">Thank you for your order</h1>
          <p className="mt-3 text-sm text-muted">
            Order number{' '}
            <strong data-testid="order-number" className="font-medium tracking-wide text-charcoal">
              {order.orderNumber}
            </strong>
            {when ? <> &middot; placed {when}</> : null}
          </p>
          <p className="mt-2 text-sm text-muted">A confirmation is on its way to {order.customerEmail}.</p>
        </header>

        <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_26rem] lg:items-start">
          <div className="space-y-8">
            <section aria-labelledby="delivery-heading">
              <h2 id="delivery-heading" className="font-serif text-2xl text-charcoal">
                Delivering to
              </h2>
              <address className="mt-3 text-sm not-italic leading-relaxed text-muted">
                <span className="text-charcoal">{address.fullName}</span>
                <br />
                {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
                <br />
                {address.city}, {address.state} {address.pincode}
                <br />
                Mobile {address.phone}
              </address>
            </section>
            <section aria-labelledby="payment-heading">
              <h2 id="payment-heading" className="font-serif text-2xl text-charcoal">
                Payment
              </h2>
              <p className="mt-3 text-sm text-muted">
                {order.paymentMethod === 'COD'
                  ? `Cash on delivery. Please keep ${formatMoney(order.total)} ready when your order arrives.`
                  : 'Online payment.'}
              </p>
            </section>
            {order.customerNote ? (
              <section aria-labelledby="note-heading">
                <h2 id="note-heading" className="font-serif text-2xl text-charcoal">
                  Delivery note
                </h2>
                <p className="mt-3 text-sm text-muted">{order.customerNote}</p>
              </section>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Link to="/shop" className="btn btn-primary">
                Continue shopping
              </Link>
              <Link to="/account/orders" className="btn btn-outline">
                View my orders
              </Link>
            </div>
          </div>
          <OrderSummary model={fromOrder(order)} />
        </div>
      </div>
    )
  }

  return (
    <div className="container-page py-12 lg:py-16">
      <Seo title="Order confirmed" path={`/checkout/confirmation/${orderNumber}`} noindex />
      {body}
    </div>
  )
}

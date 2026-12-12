import { Link, useParams } from 'react-router-dom'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { ButtonLink, ErrorBanner, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { ordersApi } from '../api'
import { OrderActions } from '../components/OrderActions'
import { OrderItemsCard, OrderSidebar, StatusTimeline } from '../components/OrderSections'

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" aria-busy="true" aria-label="Loading order">
      <div className="space-y-6">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  )
}

export default function OrderDetailPage() {
  const { id } = useParams()
  const orderId = Number(id)
  const valid = Number.isInteger(orderId) && orderId > 0
  const query = useQuery((signal) => ordersApi.get(orderId, signal), String(id), valid)
  const detail = query.data
  useDocumentTitle(detail ? `Order ${detail.order.orderNumber}` : 'Order')

  if (!valid) {
    return (
      <>
        <PageHeader title="Order not found" description="That order number is not valid." />
        <ButtonLink to="/orders" variant="secondary">
          Back to orders
        </ButtonLink>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={detail ? `Order ${detail.order.orderNumber}` : 'Order'}
        description={detail ? `Placed ${formatDateTime(detail.order.placedAt)} · ${detail.order.itemCount} ${detail.order.itemCount === 1 ? 'item' : 'items'}` : undefined}
        actions={
          <>
            {detail ? <StatusBadge status={detail.order.status} className="px-3 py-1 text-sm" /> : null}
            <Link to="/orders" className="text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
              All orders
            </Link>
          </>
        }
      />
      {query.error && !detail ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
      {query.error && detail ? (
        <div className="mb-4">
          <ErrorBanner message={query.error} onRetry={query.reload} />
        </div>
      ) : null}
      {!detail && !query.error ? <DetailSkeleton /> : null}
      {detail ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <OrderItemsCard order={detail.order} />
            <StatusTimeline history={detail.history} />
            {detail.order.cancelReason ? (
              <p className="rounded-sm border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger" role="note">
                Cancelled{detail.order.cancelledAt ? ` on ${formatDateTime(detail.order.cancelledAt)}` : ''}: {detail.order.cancelReason}
              </p>
            ) : null}
          </div>
          <div className="space-y-6">
            <OrderActions detail={detail} onUpdated={query.setData} onStale={query.reload} />
            <OrderSidebar detail={detail} />
          </div>
        </div>
      ) : null}
    </>
  )
}

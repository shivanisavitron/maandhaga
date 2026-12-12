import { Link } from 'react-router-dom'
import { ErrorBanner, Card, Skeleton } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { returnsApi } from '../api'
import { returnTypeLabel } from '../logic'
import { ReturnStatusBadge } from './ReturnStatusBadge'

interface Props {
  orderId: number
  orderNumber: string
}

/**
 * "Returns and refunds of this order": every request of the order with a link to it, plus a link to the order's refunds.
 * Self-contained so the order detail page can mount it as `<OrderReturnsPanel orderId={...} orderNumber={...} />`.
 * `q` is a contains-match on the server, so the result is narrowed to this exact order here.
 */
export function OrderReturnsPanel({ orderId, orderNumber }: Props) {
  const query = useQuery((signal) => returnsApi.list({ q: orderNumber, page: 0, size: 100 }, signal), `${orderId}:${orderNumber}`)
  const items = (query.data?.items ?? []).filter((r) => r.orderId === orderId)
  return (
    <Card className="p-5">
      <h2 className="font-serif text-2xl text-charcoal">Returns and refunds</h2>
      {query.error ? (
        <div className="mt-3">
          <ErrorBanner message={query.error} onRetry={query.reload} />
        </div>
      ) : null}
      {!query.data && !query.error ? <Skeleton className="mt-3 h-16 w-full" /> : null}
      {query.data ? (
        items.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No return or exchange requests for this order.</p>
        ) : (
          <ul className="mt-3 divide-y divide-nude/40 text-sm">
            {items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <Link to={`/returns/${r.id}`} className="font-medium text-charcoal underline underline-offset-4">
                    {returnTypeLabel(r.type)} #{r.id}
                  </Link>
                  <p className="truncate text-xs text-muted">
                    {r.productName} · Qty {r.quantity} · {formatDateTime(r.createdAt)}
                  </p>
                </div>
                <ReturnStatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        )
      ) : null}
      <p className="mt-3 text-sm">
        <Link to={`/refunds?q=${encodeURIComponent(orderNumber)}`} className="text-charcoal underline underline-offset-4">
          View refunds of this order
        </Link>
      </p>
    </Card>
  )
}

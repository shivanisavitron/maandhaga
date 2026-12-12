import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Card, EmptyState, ErrorBanner, Skeleton } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { dashboardApi } from '../api'

const RECENT_LIMIT = 8
const LOW_STOCK_LIMIT = 6

export function RecentOrdersPanel() {
  const query = useQuery((signal) => dashboardApi.recentOrders(RECENT_LIMIT, signal), 'recent')
  const orders = query.data
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl text-charcoal">Recent orders</h2>
        <Link to="/orders" className="text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
          View all
        </Link>
      </div>
      <div className="mt-3">
        {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
        {!orders && !query.error ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading recent orders">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : null}
        {orders && orders.length === 0 ? <EmptyState title="No orders yet" message="New orders will be listed here." /> : null}
        {orders && orders.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm md:min-w-full">
              <caption className="sr-only">Most recent orders</caption>
              <thead>
                <tr className="border-b border-nude/50 text-left text-xs uppercase tracking-wider text-muted">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Order
                  </th>
                  <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">
                    Customer
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Status
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-nude/30 last:border-b-0">
                    <td className="py-2.5 pr-4">
                      <Link to={`/orders/${o.id}`} className="font-medium text-charcoal underline-offset-4 hover:underline">
                        {o.orderNumber}
                      </Link>
                      <p className="text-xs text-muted">{formatDateTime(o.placedAt)}</p>
                    </td>
                    <td className="hidden max-w-48 truncate py-2.5 pr-4 text-muted sm:table-cell">{o.customerName ?? o.customerEmail ?? '–'}</td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="py-2.5 text-right font-medium text-charcoal">{formatMoney(o.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </Card>
  )
}

export function LowStockPanel() {
  const query = useQuery((signal) => dashboardApi.lowStock(LOW_STOCK_LIMIT, signal), 'low-stock')
  const page = query.data
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl text-charcoal">Low stock</h2>
        <Link to="/inventory" className="text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
          Open inventory
        </Link>
      </div>
      <div className="mt-3">
        {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
        {!page && !query.error ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading low stock">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : null}
        {page && page.items.length === 0 ? <EmptyState title="Stock levels are healthy" message="Nothing is at or below its alert level." /> : null}
        {page && page.items.length > 0 ? (
          <>
            <ul className="divide-y divide-nude/40">
              {page.items.map((r) => (
                <li key={r.variantId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <Link to="/inventory" className="block truncate text-sm font-medium text-charcoal underline-offset-4 hover:underline">
                      {r.productName}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      {r.sizeLabel} / {r.colorName} · {r.sku}
                    </p>
                  </div>
                  <StatusBadge status={r.available <= 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'} label={r.available <= 0 ? 'Out of stock' : `${r.available} left`} />
                </li>
              ))}
            </ul>
            {page.totalItems > page.items.length ? (
              <p className="mt-3 text-xs text-muted">
                and {page.totalItems - page.items.length} more.{' '}
                <Link to="/inventory" className="text-charcoal underline underline-offset-4">
                  See all in inventory
                </Link>
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </Card>
  )
}

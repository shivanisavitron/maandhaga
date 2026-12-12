import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Pagination } from '../../../components/common/Pagination'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { formatMoney } from '../../../utils/formatMoney'
import { ordersApi } from '../api'
import { StatusBadge } from '../components/StatusBadge'
import { Thumb } from '../components/Thumb'
import { formatDate, variantLabel } from '../format'
import { orderStatusLabel, orderStatusTone } from '../status'

const PAGE_SIZE = 10

function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(n) && n >= 1 ? n : 1
}

/** Order history: newest first, paged (`?page=` is 1-based in the URL, the API is 0-based). */
export default function OrdersPage() {
  const [params, setParams] = useSearchParams()
  const page = parsePage(params.get('page'))
  const { data, error, loading, reload } = useAsync((signal) => ordersApi.list(page - 1, PAGE_SIZE, signal), [page])

  const goTo = (p: number) => {
    setParams(p > 1 ? { page: String(p) } : {})
    window.scrollTo({ top: 0 })
  }

  let body
  if (error) {
    body = <ErrorBanner message={error.message} onRetry={reload} />
  } else if (loading && !data) {
    body = (
      <div role="status" aria-label="Loading your orders" className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    )
  } else if (data && data.items.length === 0) {
    body =
      page > 1 ? (
        <EmptyState title="No orders on this page" action={{ label: 'Back to your orders', to: '/account/orders' }} />
      ) : (
        <EmptyState title="No orders yet" message="When you place an order it will appear here, with its tracking." action={{ label: 'Shop now', to: '/shop' }} />
      )
  } else if (data) {
    body = (
      <>
        <ul className="space-y-5" aria-label="Your orders">
          {data.items.map((o) => {
            const more = o.itemCount - o.preview.reduce((sum, p) => sum + p.quantity, 0)
            return (
              <li key={o.orderNumber} className="border border-nude p-5 transition-colors duration-200 hover:border-charcoal sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium tracking-wide text-charcoal">{o.orderNumber}</p>
                    <p className="mt-1 text-xs text-muted">
                      Placed on <time dateTime={o.placedAt}>{formatDate(o.placedAt)}</time>
                    </p>
                  </div>
                  <StatusBadge label={orderStatusLabel(o.status)} tone={orderStatusTone(o.status)} />
                </div>

                <ul className="mt-5 flex flex-wrap gap-4">
                  {o.preview.map((p, i) => (
                    <li key={i} className="flex w-full min-w-0 items-center gap-4 sm:w-auto sm:max-w-xs">
                      <Thumb src={p.imageUrl} className="h-20 w-16" />
                      <div className="min-w-0 text-sm">
                        <p className="truncate text-charcoal">{p.productName}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {[variantLabel(p), `Qty ${p.quantity}`].filter(Boolean).join(' - ')}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
                {more > 0 ? <p className="mt-3 text-xs text-muted">+ {more} more {more === 1 ? 'item' : 'items'}</p> : null}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-nude/60 pt-4">
                  <p className="text-sm text-muted">
                    {o.itemCount} {o.itemCount === 1 ? 'item' : 'items'} &middot; <span className="font-medium text-charcoal">{formatMoney(o.total)}</span>
                  </p>
                  <Link to={`/account/orders/${encodeURIComponent(o.orderNumber)}`} className="btn btn-outline" aria-label={`View details of order ${o.orderNumber}`}>
                    View details
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
        <Pagination page={data.page + 1} totalPages={data.totalPages} onChange={goTo} />
      </>
    )
  }

  return (
    <>
      <Seo title="My orders" noindex />
      <h2 className="font-serif text-3xl text-charcoal">Your orders</h2>
      <div className="mt-8">{body}</div>
    </>
  )
}

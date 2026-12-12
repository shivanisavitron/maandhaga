import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Pagination } from '../../../components/common/Pagination'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { StatusBadge } from '../../orders/components/StatusBadge'
import { Thumb } from '../../orders/components/Thumb'
import { formatDate, variantLabel } from '../../orders/format'
import { returnsApi } from '../api'
import { returnStatusLabel, returnStatusTone, returnTypeLabel } from '../returnStatus'

const PAGE_SIZE = 10

function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(n) && n >= 1 ? n : 1
}

/** The customer's return and exchange requests, newest first. */
export default function ReturnsPage() {
  const [params, setParams] = useSearchParams()
  const page = parsePage(params.get('page'))
  const { data, error, loading, reload } = useAsync((signal) => returnsApi.list(page - 1, PAGE_SIZE, signal), [page])

  const goTo = (p: number) => {
    setParams(p > 1 ? { page: String(p) } : {})
    window.scrollTo({ top: 0 })
  }

  let body
  if (error) {
    body = <ErrorBanner message={error.message} onRetry={reload} />
  } else if (loading && !data) {
    body = (
      <div role="status" aria-label="Loading your returns" className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    )
  } else if (data && data.items.length === 0) {
    body =
      page > 1 ? (
        <EmptyState title="No requests on this page" action={{ label: 'Back to your returns', to: '/account/returns' }} />
      ) : (
        <EmptyState
          title="No returns or exchanges"
          message="Delivered something that is not quite right? Open the order and choose Return or exchange."
          action={{ label: 'View my orders', to: '/account/orders' }}
        />
      )
  } else if (data) {
    body = (
      <>
        <ul className="space-y-5" aria-label="Your returns">
          {data.items.map((r) => (
            <li key={r.id} className="flex gap-4 border border-nude p-5 transition-colors duration-200 hover:border-charcoal">
              <Thumb src={r.imageUrl} className="h-24 w-[4.5rem]" />
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-charcoal">{r.productName}</p>
                  <StatusBadge label={returnStatusLabel(r.status)} tone={returnStatusTone(r.status)} />
                </div>
                <p className="mt-1 text-muted">{[variantLabel(r), `Qty ${r.quantity}`].filter(Boolean).join(' - ')}</p>
                <p className="mt-1 text-muted">
                  {returnTypeLabel(r.type)} &middot; {r.reasonLabel} &middot; requested <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
                </p>
                <p className="mt-1 text-xs text-muted">Order {r.orderNumber}</p>
                <Link to={`/account/returns/${r.id}`} className="mt-3 inline-block text-charcoal underline underline-offset-4 hover:no-underline" aria-label={`View ${returnTypeLabel(r.type).toLowerCase()} request for ${r.productName}`}>
                  View request
                </Link>
              </div>
            </li>
          ))}
        </ul>
        <Pagination page={data.page + 1} totalPages={data.totalPages} onChange={goTo} />
      </>
    )
  }

  return (
    <>
      <Seo title="My returns" noindex />
      <h2 className="font-serif text-3xl text-charcoal">Returns and exchanges</h2>
      <div className="mt-8">{body}</div>
    </>
  )
}

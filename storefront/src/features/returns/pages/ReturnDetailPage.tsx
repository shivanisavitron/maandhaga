import { Link, useLocation, useParams } from 'react-router-dom'
import { EmptyState, ErrorBanner, Skeleton, SuccessBanner } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { StatusBadge } from '../../orders/components/StatusBadge'
import { Thumb } from '../../orders/components/Thumb'
import { formatDate, formatDateTime, variantLabel } from '../../orders/format'
import { returnsApi } from '../api'
import { refundStatusLabel, RETURN_STEPS, returnStatusLabel, returnStatusTone, returnStepIndex, returnTypeLabel } from '../returnStatus'

/** One return or exchange request: status path, the store's note and any refunds. */
export default function ReturnDetailPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const justCreated = (location.state as { created?: boolean } | null)?.created === true
  const { data: r, error, reload } = useAsync((signal) => returnsApi.get(id, signal), [id])

  let body
  if (error) {
    body =
      error.code === 'RETURN_NOT_FOUND' ? (
        <EmptyState title="We could not find that request" action={{ label: 'View my returns', to: '/account/returns' }} />
      ) : (
        <ErrorBanner message={error.message} onRetry={reload} />
      )
  } else if (!r) {
    body = (
      <div role="status" aria-label="Loading your request" className="space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  } else {
    const step = returnStepIndex(r.status)
    const rejected = r.status === 'REJECTED'
    body = (
      <>
        {justCreated ? (
          <SuccessBanner className="mb-8">
            Your {returnTypeLabel(r.type).toLowerCase()} request has been sent. We will review it and email you the next steps.
          </SuccessBanner>
        ) : null}
        <header className="flex flex-wrap items-center gap-3">
          <h2 className="font-serif text-3xl text-charcoal lg:text-4xl">
            {returnTypeLabel(r.type)} request #{r.id}
          </h2>
          <StatusBadge label={returnStatusLabel(r.status)} tone={returnStatusTone(r.status)} />
        </header>
        <p className="mt-2 text-sm text-muted">
          For order{' '}
          <Link to={`/account/orders/${encodeURIComponent(r.orderNumber)}`} className="text-charcoal underline underline-offset-4">
            {r.orderNumber}
          </Link>{' '}
          &middot; requested <time dateTime={r.createdAt}>{formatDateTime(r.createdAt)}</time>
        </p>

        <div className="mt-8 flex gap-4 border-y border-nude/60 py-5">
          <Thumb src={r.imageUrl} className="h-28 w-20" />
          <div className="text-sm">
            <p className="font-medium text-charcoal">{r.productName}</p>
            <p className="mt-1 text-muted">{variantLabel(r)}</p>
            <p className="mt-1 text-muted">
              {formatMoney(r.unitPrice)} &times; {r.quantity}
            </p>
            <p className="mt-3 text-muted">
              Reason: <span className="text-charcoal">{r.reasonLabel}</span>
            </p>
            {r.comments ? <p className="mt-1 text-muted">Your comments: {r.comments}</p> : null}
          </div>
        </div>

        <section aria-labelledby="progress-heading" className="mt-10">
          <h3 id="progress-heading" className="font-serif text-2xl text-charcoal">
            Progress
          </h3>
          {rejected ? (
            <p className="mt-4 text-sm text-danger">This request was not accepted.</p>
          ) : (
            <ol className="mt-5 grid gap-4 sm:grid-cols-5">
              {RETURN_STEPS.map((s, i) => {
                const done = i <= step
                return (
                  <li key={s} aria-current={i === step ? 'step' : undefined} className="flex items-center gap-3 sm:block">
                    <span
                      aria-hidden="true"
                      className={cn('block h-1 w-8 shrink-0 sm:mb-3 sm:w-full', done ? 'bg-charcoal' : 'bg-nude/60')}
                    />
                    <span className={cn('text-xs uppercase tracking-[0.12em]', done ? 'text-charcoal' : 'text-muted')}>
                      {returnStatusLabel(s)}
                      <span className="sr-only">{done ? (i === step ? ' (current step)' : ' (done)') : ' (not yet)'}</span>
                    </span>
                  </li>
                )
              })}
            </ol>
          )}
          {r.adminNote ? (
            <div className="mt-6 border border-nude bg-beige/40 p-5 text-sm">
              <p className="text-xs uppercase tracking-[0.14em] text-muted">Note from the store</p>
              <p className="mt-2 text-charcoal">{r.adminNote}</p>
            </div>
          ) : null}
        </section>

        {r.refunds.length > 0 ? (
          <section aria-labelledby="refund-heading" className="mt-10">
            <h3 id="refund-heading" className="font-serif text-2xl text-charcoal">
              Refund
            </h3>
            <ul className="mt-4 space-y-2 text-sm">
              {r.refunds.map((f) => (
                <li key={f.id} className="flex flex-wrap justify-between gap-2 border-b border-nude/60 pb-2">
                  <span className="text-charcoal">
                    {formatMoney(f.amount)} &middot; {refundStatusLabel(f.status)}
                  </span>
                  {f.processedAt ? <span className="text-muted">on {formatDate(f.processedAt)}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </>
    )
  }

  return (
    <>
      <Seo title={`Request #${id}`} noindex />
      <Link to="/account/returns" className="mb-6 inline-block text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
        &larr; All returns
      </Link>
      {body}
    </>
  )
}

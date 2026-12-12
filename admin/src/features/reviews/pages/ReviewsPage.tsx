import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField } from '../../../components/common/fields'
import { Pagination } from '../../../components/common/Pagination'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { reviewsApi } from '../api'
import type { AdminReview, ModerationStatus, ReviewStatus } from '../types'

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`Rated ${rating} out of 5`} className="whitespace-nowrap text-base tracking-widest text-charcoal">
      {'★'.repeat(rating)}
      <span className="text-nude">{'★'.repeat(Math.max(0, 5 - rating))}</span>
    </span>
  )
}

const FILTERS: { value: ReviewStatus | ''; label: string }[] = [
  { value: 'PENDING', label: 'Waiting for review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: '', label: 'All reviews' },
]

const EMPTY_TITLE: Record<string, string> = {
  PENDING: 'Nothing waiting for review',
  APPROVED: 'No approved reviews',
  REJECTED: 'No rejected reviews',
  '': 'No reviews yet',
}

export default function ReviewsPage() {
  useDocumentTitle('Reviews')
  const toast = useToast()
  const [status, setStatus] = useState<ReviewStatus | ''>('PENDING')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<AdminReview | null>(null)

  const query = useQuery((signal) => reviewsApi.list({ status, page, size }, signal), JSON.stringify({ status, page, size }))
  const data = query.data

  async function moderate(review: AdminReview, next: ModerationStatus) {
    setBusyId(review.id)
    try {
      await reviewsApi.moderate(review.id, next)
      toast.success(next === 'APPROVED' ? 'Review approved. It is now public.' : 'Review rejected. It is not shown in the shop.')
      query.reload()
    } catch (e) {
      toast.error(errorMessage(e, 'Could not update the review.'))
    } finally {
      setBusyId(null)
    }
  }

  async function remove() {
    if (!deleting) return
    await reviewsApi.remove(deleting.id)
    toast.success('Review deleted.')
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader title="Reviews" description="Customers' reviews wait here until you approve them. Only approved reviews appear in the shop and count towards a product's rating." />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <SelectField
          label="Show"
          value={status}
          className="w-56"
          onChange={(e) => {
            setStatus(e.target.value as ReviewStatus | '')
            setPage(0)
          }}
        >
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </SelectField>
      </div>

      {query.error ? (
        <div className="mb-4">
          <ErrorBanner message={query.error} onRetry={query.reload} />
        </div>
      ) : null}

      {!data && !query.error ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading reviews">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : null}

      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState title={EMPTY_TITLE[status]} message={status === 'PENDING' ? 'New customer reviews will show up here.' : undefined} />
        </Card>
      ) : null}

      {data && data.items.length > 0 ? (
        <Card className={query.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <ul aria-label="Reviews">
            {data.items.map((r) => (
              <li key={r.id} className="border-b border-nude/40 p-5 last:border-b-0">
                <article aria-label={`Review of ${r.product.name} by ${r.reviewer.name}`} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars rating={r.rating} />
                    <StatusBadge status={r.status} />
                    {r.verifiedPurchase ? <span className="text-xs text-success">Verified purchase</span> : <span className="text-xs text-muted">Not a verified purchase</span>}
                  </div>
                  {r.title ? <h2 className="text-base font-medium text-charcoal">{r.title}</h2> : null}
                  {r.body ? <p className="max-w-3xl whitespace-pre-line text-sm text-charcoal">{r.body}</p> : <p className="text-sm italic text-muted">No written review.</p>}
                  <p className="text-xs text-muted">
                    <Link to={`/products/${r.product.id}`} className="text-charcoal underline underline-offset-4">
                      {r.product.name}
                    </Link>
                    {' · '}
                    {r.reviewer.name} ({r.reviewer.email}) · <time dateTime={r.createdAt}>{formatDateTime(r.createdAt)}</time>
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {r.status !== 'APPROVED' ? (
                      <Button size="sm" loading={busyId === r.id} disabled={busyId !== null} onClick={() => moderate(r, 'APPROVED')} aria-label={`Approve review by ${r.reviewer.name}`}>
                        Approve
                      </Button>
                    ) : null}
                    {r.status !== 'REJECTED' ? (
                      <Button size="sm" variant="secondary" disabled={busyId !== null} onClick={() => moderate(r, 'REJECTED')} aria-label={`Reject review by ${r.reviewer.name}`}>
                        Reject
                      </Button>
                    ) : null}
                    <Button size="sm" variant="danger" disabled={busyId !== null} onClick={() => setDeleting(r)} aria-label={`Delete review by ${r.reviewer.name}`}>
                      Delete
                    </Button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <Pagination
            page={data.page}
            size={data.size}
            totalItems={data.totalItems}
            totalPages={data.totalPages}
            onPageChange={setPage}
            onSizeChange={(s) => {
              setSize(s)
              setPage(0)
            }}
          />
        </Card>
      ) : null}

      <ConfirmDialog open={deleting !== null} title="Delete review?" confirmLabel="Delete review" danger onClose={() => setDeleting(null)} onConfirm={remove}>
        <p>
          The review by <strong>{deleting?.reviewer.name}</strong> of <strong>{deleting?.product.name}</strong> is removed permanently and the product's rating is recalculated. Reject it instead if you only want to hide it.
        </p>
      </ConfirmDialog>
    </>
  )
}

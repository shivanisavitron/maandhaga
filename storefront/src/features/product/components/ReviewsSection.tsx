import { useState } from 'react'
import { catalogApi } from '../../../api/catalog'
import { ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Pagination } from '../../../components/common/Pagination'
import { StarRating } from '../../../components/common/StarRating'
import { useAsync } from '../../../hooks/useAsync'

const REVIEWS_PER_PAGE = 5

/** Approved reviews of a product (GET /products/{slug}/reviews), newest first. */
export function ReviewsSection({ slug, avgRating, reviewCount }: { slug: string; avgRating?: number; reviewCount?: number }) {
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useAsync((signal) => catalogApi.reviews(slug, page - 1, REVIEWS_PER_PAGE, signal), [slug, page])

  return (
    <section aria-labelledby="reviews-heading" className="mt-20 border-t border-nude/60 pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="reviews-heading" className="font-serif text-3xl text-charcoal">
          Customer reviews
        </h2>
        {avgRating && reviewCount ? (
          <p className="flex items-center gap-3 text-sm text-muted">
            <StarRating rating={avgRating} size={16} />
            {avgRating.toFixed(1)} out of 5 ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
          </p>
        ) : null}
      </div>

      <div className="mt-8">
        {error ? (
          <ErrorBanner message={error.message} onRetry={reload} />
        ) : loading && !data ? (
          <div role="status" aria-label="Loading reviews" className="space-y-6">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : data && data.items.length === 0 ? (
          <p className="text-sm text-muted">No reviews yet. Purchased this piece? Reviews from verified buyers appear here.</p>
        ) : data ? (
          <>
            <ul className="divide-y divide-nude/60">
              {data.items.map((r) => (
                <li key={r.id} className="py-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <StarRating rating={r.rating} />
                    {r.title ? <h3 className="font-serif text-xl text-charcoal">{r.title}</h3> : null}
                  </div>
                  {r.body ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-charcoal">{r.body}</p> : null}
                  <p className="mt-3 text-xs text-muted">
                    {r.reviewerName}
                    {r.verifiedPurchase ? ' - Verified purchase' : ''} -{' '}
                    <time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
                  </p>
                </li>
              ))}
            </ul>
            <Pagination page={data.page + 1} totalPages={data.totalPages} onChange={setPage} />
          </>
        ) : null}
      </div>
    </section>
  )
}

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBanner, Skeleton } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import { formatMoney, formatNumber } from '../../../utils/format'
import { dashboardApi } from '../api'
import type { DashboardSummary } from '../types'

function Tile({ label, value, children, to }: { label: string; value: string; children?: ReactNode; to?: string }) {
  // With a link the label is the link and its ::after stretches over the whole tile, so the tile is one click target.
  return (
    <div className={`relative rounded-sm border border-nude/50 bg-brand-white p-5 ${to ? 'transition-colors duration-150 focus-within:border-charcoal hover:bg-beige/30' : ''}`}>
      <dt className="text-xs uppercase tracking-wider text-muted">
        {to ? (
          <Link to={to} className="uppercase tracking-wider after:absolute after:inset-0 hover:text-charcoal">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="mt-2">
        <span className="block font-serif text-3xl leading-none text-charcoal">{value}</span>
        {children ? <span className="mt-2 block text-xs text-muted">{children}</span> : null}
      </dd>
    </div>
  )
}

function KpiSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading key figures">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="rounded-sm border border-nude/50 p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-8 w-32" />
          <Skeleton className="mt-3 h-3 w-40" />
        </div>
      ))}
    </div>
  )
}

export function KpiTiles({ summary }: { summary: DashboardSummary }) {
  const s = summary
  return (
    <>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Tile label="Revenue" value={formatMoney(s.totalRevenue)}>
          Today {formatMoney(s.todayRevenue)} · This month {formatMoney(s.monthRevenue)}
        </Tile>
        <Tile label="Orders" value={formatNumber(s.totalOrders)} to="/orders">
          {formatNumber(s.todayOrders)} today · {formatNumber(s.monthOrders)} this month
        </Tile>
        <Tile label="Pending orders" value={formatNumber(s.pendingOrders)} to="/orders">
          Placed, confirmed or being packed
        </Tile>
        <Tile label="Completed orders" value={formatNumber(s.completedOrders)} to="/orders">
          Delivered to customers
        </Tile>
        <Tile label="Customers" value={formatNumber(s.totalCustomers)} to="/customers">
          {formatNumber(s.newCustomersThisMonth)} new this month
        </Tile>
        <Tile label="Low stock" value={formatNumber(s.lowStockVariants)} to="/inventory">
          {formatNumber(s.lowStockVariants)} {s.lowStockVariants === 1 ? 'variant' : 'variants'} in {formatNumber(s.lowStockProducts)} {s.lowStockProducts === 1 ? 'product' : 'products'} at or below {s.lowStockThreshold}
        </Tile>
      </dl>
      <p className="mt-3 text-sm text-muted">
        <Link to="/reviews" className="underline underline-offset-4 hover:text-charcoal">
          {formatNumber(s.pendingReviews)} {s.pendingReviews === 1 ? 'review' : 'reviews'} waiting for approval
        </Link>
        {' · '}
        <Link to="/newsletter" className="underline underline-offset-4 hover:text-charcoal">
          {formatNumber(s.newsletterSubscribers)} newsletter {s.newsletterSubscribers === 1 ? 'subscriber' : 'subscribers'}
        </Link>
      </p>
    </>
  )
}

export function KpiSection() {
  const query = useQuery((signal) => dashboardApi.summary(signal), 'summary')
  return (
    <section aria-label="Key figures">
      {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
      {!query.data && !query.error ? <KpiSkeleton /> : null}
      {query.data ? <KpiTiles summary={query.data} /> : null}
    </section>
  )
}

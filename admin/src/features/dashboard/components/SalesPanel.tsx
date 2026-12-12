import { lazy, Suspense, useState } from 'react'
import { Button, Card, EmptyState, ErrorBanner, Skeleton } from '../../../components/common/ui'
import { formatMoney } from '../../../utils/format'
import { chartSummary, formatPeriod, isEmptySeries, SALES_RANGES, toChartData } from '../logic'
import type { SalesSeries } from '../types'
import type { SalesState } from '../useSales'

const RevenueBarChart = lazy(() => import('./RevenueBarChart'))

function SalesTable({ series }: { series: SalesSeries }) {
  return (
    <div className="max-h-80 overflow-auto rounded-sm border border-nude/50">
      <table className="w-full text-sm">
        <caption className="sr-only">Revenue and orders per {series.granularity === 'DAY' ? 'day' : 'month'}</caption>
        <thead className="sticky top-0 bg-beige">
          <tr className="text-left text-xs uppercase tracking-wider text-muted">
            <th scope="col" className="px-4 py-2 font-medium">
              {series.granularity === 'DAY' ? 'Day' : 'Month'}
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Orders
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Revenue
            </th>
          </tr>
        </thead>
        <tbody>
          {series.points.map((p) => (
            <tr key={p.period} className="border-t border-nude/30">
              <th scope="row" className="px-4 py-2 text-left font-normal text-charcoal">
                {formatPeriod(p.period, series.granularity, true)}
              </th>
              <td className="px-4 py-2 text-right text-muted">{p.orders}</td>
              <td className="px-4 py-2 text-right text-charcoal">{formatMoney(p.revenue)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-nude bg-beige/40 font-medium text-charcoal">
            <th scope="row" className="px-4 py-2 text-left font-medium">
              Total
            </th>
            <td className="px-4 py-2 text-right">{series.totalOrders}</td>
            <td className="px-4 py-2 text-right">{formatMoney(series.totalRevenue)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

export function SalesPanel({ sales }: { sales: SalesState }) {
  const { range, setRange, query, series } = sales
  const [asTable, setAsTable] = useState(false)
  const showTable = asTable

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl text-charcoal">Sales</h2>
          <p className="text-sm text-muted">Revenue counts orders that are placed, in progress or delivered. Days follow Indian time.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Sales period" className="inline-flex overflow-hidden rounded-sm border border-nude">
            {SALES_RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={range === r.value}
                onClick={() => setRange(r.value)}
                className={`h-8 px-3 text-xs font-medium transition-colors duration-150 ${range === r.value ? 'bg-charcoal text-brand-white' : 'bg-brand-white text-charcoal hover:bg-beige'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
            {asTable ? 'View as chart' : 'View as table'}
          </Button>
        </div>
      </div>

      <div className="mt-5" aria-busy={query.loading || undefined}>
        {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
        {!series && !query.error ? <Skeleton className="h-72 w-full" /> : null}
        {series ? (
          <figure className={query.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-label={`Sales chart, ${SALES_RANGES.find((r) => r.value === range)?.label}`}>
            {isEmptySeries(series) ? (
              <EmptyState title="No sales in this period" message="Revenue appears here as soon as orders are placed." />
            ) : showTable ? (
              <SalesTable series={series} />
            ) : (
              <Suspense fallback={<Skeleton className="h-72 w-full" />}>
                <RevenueBarChart data={toChartData(series)} />
              </Suspense>
            )}
            <figcaption aria-live="polite" className="mt-3 text-sm text-muted">{chartSummary(series, formatMoney)}</figcaption>
          </figure>
        ) : null}
      </div>
    </Card>
  )
}

export function TopProductsPanel({ sales }: { sales: SalesState }) {
  const { range, query, series } = sales
  const products = series?.topProducts ?? []
  const label = SALES_RANGES.find((r) => r.value === range)?.description ?? range
  return (
    <Card className="p-5">
      <h2 className="font-serif text-2xl text-charcoal">Best sellers</h2>
      <p className="text-sm text-muted">Most units sold in {label}.</p>
      <div className="mt-3">
        {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
        {!series && !query.error ? <Skeleton className="h-40 w-full" /> : null}
        {series && products.length === 0 ? <p className="py-6 text-center text-sm text-muted">No sales in this period.</p> : null}
        {products.length > 0 ? (
          <ol className="divide-y divide-nude/40">
            {products.map((p, i) => (
              <li key={p.productId} className="flex items-center gap-3 py-3">
                <span className="w-4 text-sm text-muted">{i + 1}</span>
                {p.imageUrl ? <img src={p.imageUrl} alt="" width={40} height={52} loading="lazy" className="h-[52px] w-10 rounded-sm bg-beige object-cover" /> : <div className="h-[52px] w-10 rounded-sm bg-beige" aria-hidden="true" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-charcoal">{p.name}</p>
                  <p className="text-xs text-muted">
                    {p.unitsSold} sold · {formatMoney(p.revenue)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </Card>
  )
}

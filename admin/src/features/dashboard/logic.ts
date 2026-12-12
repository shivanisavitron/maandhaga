import type { SalesPoint, SalesRange, SalesSeries } from './types'

export const SALES_RANGES: { value: SalesRange; label: string; description: string }[] = [
  { value: '7d', label: '7 days', description: 'the last 7 days' },
  { value: '30d', label: '30 days', description: 'the last 30 days' },
  { value: '12m', label: '12 months', description: 'the last 12 months' },
]

/** Hex values that mirror the tokens in src/index.css (SVG attributes cannot use Tailwind classes). */
export const CHART_COLORS = { charcoal: '#252525', nude: '#D8C3B0', beige: '#F5F0E8', muted: '#777777' } as const

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Label of a sales bucket. The keys are Indian calendar dates (`2026-11-14`) or months (`2026-11`); they are split as
 * text on purpose: `new Date('2026-11-14')` is UTC midnight and can show the previous day in some time zones.
 */
export function formatPeriod(period: string, granularity: 'DAY' | 'MONTH', long = false): string {
  const parts = period.split('-')
  const year = parts[0]
  const month = Number(parts[1])
  if (!year || !Number.isInteger(month) || month < 1 || month > 12) return period
  if (granularity === 'MONTH') return long ? `${MONTHS_LONG[month - 1]} ${year}` : `${MONTHS[month - 1]} ’${year.slice(2)}`
  const day = Number(parts[2])
  if (!Number.isInteger(day)) return period
  return long ? `${day} ${MONTHS[month - 1]} ${year}` : `${day} ${MONTHS[month - 1]}`
}

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })

/** Short money for chart axes: ₹1.2K, ₹3L. */
export function formatCompactMoney(value: number): string {
  return `₹${compact.format(value)}`
}

export interface ChartDatum {
  period: string
  label: string
  longLabel: string
  revenue: number
  orders: number
}

export function toChartData(series: Pick<SalesSeries, 'points' | 'granularity'>): ChartDatum[] {
  return series.points.map((p: SalesPoint) => ({
    period: p.period,
    label: formatPeriod(p.period, series.granularity),
    longLabel: formatPeriod(p.period, series.granularity, true),
    revenue: p.revenue,
    orders: p.orders,
  }))
}

/** True when every bucket is empty (a chart of zeros says nothing). */
export function isEmptySeries(series: Pick<SalesSeries, 'points'>): boolean {
  return series.points.every((p) => p.revenue === 0 && p.orders === 0)
}

export function chartSummary(series: SalesSeries, money: (n: number) => string): string {
  const range = SALES_RANGES.find((r) => r.value === series.range)?.description ?? series.range
  const first = series.points[0]
  const last = series.points[series.points.length - 1]
  const span = first && last ? `, from ${formatPeriod(first.period, series.granularity, true)} to ${formatPeriod(last.period, series.granularity, true)}` : ''
  return `Revenue over ${range}${span}: ${money(series.totalRevenue)} from ${series.totalOrders} ${series.totalOrders === 1 ? 'order' : 'orders'}.`
}

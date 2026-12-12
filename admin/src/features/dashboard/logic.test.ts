import { chartSummary, formatCompactMoney, formatPeriod, isEmptySeries, toChartData } from './logic'
import type { SalesSeries } from './types'

const series: SalesSeries = {
  range: '7d',
  granularity: 'DAY',
  from: '2026-11-14',
  to: '2026-11-15',
  timeZone: 'Asia/Kolkata',
  points: [
    { period: '2026-11-14', revenue: 0, orders: 0 },
    { period: '2026-11-15', revenue: 2599, orders: 2 },
  ],
  totalRevenue: 2599,
  totalOrders: 2,
  topProducts: [],
}

describe('formatPeriod', () => {
  it('formats Indian calendar days without going through Date (no UTC shift)', () => {
    expect(formatPeriod('2026-11-14', 'DAY')).toBe('14 Nov')
    expect(formatPeriod('2026-01-01', 'DAY', true)).toBe('1 Jan 2026')
    expect(formatPeriod('2026-12-31', 'DAY')).toBe('31 Dec')
  })

  it('formats months', () => {
    expect(formatPeriod('2026-11', 'MONTH')).toBe('Nov ’26')
    expect(formatPeriod('2026-02', 'MONTH', true)).toBe('February 2026')
  })

  it('returns an unexpected key unchanged', () => {
    expect(formatPeriod('soon', 'DAY')).toBe('soon')
    expect(formatPeriod('2026-13-01', 'DAY')).toBe('2026-13-01')
  })
})

describe('chart helpers', () => {
  it('maps the points to chart data with short and long labels', () => {
    expect(toChartData(series)[1]).toEqual({ period: '2026-11-15', label: '15 Nov', longLabel: '15 Nov 2026', revenue: 2599, orders: 2 })
  })

  it('detects a series without any sale', () => {
    expect(isEmptySeries(series)).toBe(false)
    expect(isEmptySeries({ points: [{ period: '2026-11-14', revenue: 0, orders: 0 }] })).toBe(true)
  })

  it('writes a plain-language summary for screen readers', () => {
    expect(chartSummary(series, (n) => `Rs ${n}`)).toBe('Revenue over the last 7 days, from 14 Nov 2026 to 15 Nov 2026: Rs 2599 from 2 orders.')
  })

  it('abbreviates axis money', () => {
    expect(formatCompactMoney(1500)).toMatch(/^₹1\.5K$/i)
  })
})

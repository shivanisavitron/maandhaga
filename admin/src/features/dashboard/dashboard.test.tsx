import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { inventoryRow } from '../../test/fixtures'
import { server } from '../../test/server'
import { API, fail, ok, page, renderApp } from '../../test/utils'
import type { DashboardSummary, RecentOrder, SalesSeries } from './types'

// No ResizeObserver stub on purpose: without one recharts' ResponsiveContainer keeps its initialDimension (640 x 280), which is what jsdom needs.

const summary: DashboardSummary = {
  totalRevenue: 1250000,
  todayRevenue: 4599,
  monthRevenue: 183450.5,
  totalOrders: 412,
  todayOrders: 3,
  monthOrders: 57,
  pendingOrders: 9,
  completedOrders: 301,
  totalCustomers: 188,
  newCustomersThisMonth: 12,
  lowStockProducts: 4,
  lowStockVariants: 7,
  lowStockThreshold: 5,
  pendingReviews: 6,
  newsletterSubscribers: 240,
  ordersByStatus: { PLACED: 4 },
  timeZone: 'Asia/Kolkata',
  asOf: '2026-11-20T17:32:38.805Z',
}

function sales(range: SalesSeries['range'] = '7d', over: Partial<SalesSeries> = {}): SalesSeries {
  return {
    range,
    granularity: range === '12m' ? 'MONTH' : 'DAY',
    from: range === '12m' ? '2025-12' : '2026-11-14',
    to: range === '12m' ? '2026-11' : '2026-11-15',
    timeZone: 'Asia/Kolkata',
    points:
      range === '12m'
        ? [
            { period: '2026-10', revenue: 5000, orders: 4 },
            { period: '2026-11', revenue: 8000, orders: 6 },
          ]
        : [
            { period: '2026-11-14', revenue: 0, orders: 0 },
            { period: '2026-11-15', revenue: 2599, orders: 2 },
          ],
    totalRevenue: range === '12m' ? 13000 : 2599,
    totalOrders: range === '12m' ? 10 : 2,
    topProducts: [{ productId: 12, name: 'Chikankari Kurti', slug: 'chikankari-kurti', imageUrl: '/media/abc.jpg', unitsSold: 9, revenue: 8991 }],
    ...over,
  }
}

const recent: RecentOrder[] = [
  { id: 31, orderNumber: 'MD-20261120-48213', customerName: 'Asha Rao', customerEmail: 'asha@example.com', status: 'PLACED', paymentMethod: 'COD', paymentStatus: 'COD_PENDING', totalAmount: 2148, placedAt: '2026-11-20T09:14:00Z' },
]

function serveAll() {
  const ranges: string[] = []
  server.use(
    http.get(`${API}/admin/dashboard/summary`, () => ok(summary)),
    http.get(`${API}/admin/dashboard/sales`, ({ request }) => {
      const range = new URL(request.url).searchParams.get('range') as SalesSeries['range']
      ranges.push(range)
      return ok(sales(range))
    }),
    http.get(`${API}/admin/dashboard/recent-orders`, () => ok(recent)),
    http.get(`${API}/admin/inventory/low-stock`, () => ok(page([inventoryRow({ sku: 'SKU-LOW', onHand: 2, available: 2, lowStock: true }), inventoryRow({ variantId: 56, sku: 'SKU-OUT', productName: 'Rose Dupatta', onHand: 0, available: 0, lowStock: true })], { totalItems: 7 }))),
  )
  return ranges
}

describe('Dashboard', () => {
  it('shows the key figures from the summary', async () => {
    serveAll()
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    const figures = await screen.findByRole('region', { name: 'Key figures' })
    expect(await within(figures).findByText('₹12,50,000')).toBeInTheDocument()
    expect(within(figures).getByText(/Today ₹4,599 · This month ₹1,83,450.5/)).toBeInTheDocument()
    expect(within(figures).getByText('412')).toBeInTheDocument()
    expect(within(figures).getByText('301')).toBeInTheDocument()
    expect(within(figures).getByText('188')).toBeInTheDocument()
    expect(within(figures).getByText('12 new this month')).toBeInTheDocument()
    expect(within(figures).getByText(/7 variants in 4 products at or below 5/)).toBeInTheDocument()
    expect(within(figures).getByRole('link', { name: 'Low stock' })).toHaveAttribute('href', '/inventory')
    expect(within(figures).getByRole('link', { name: '6 reviews waiting for approval' })).toHaveAttribute('href', '/reviews')
  })

  it('draws the sales chart, switches range and offers the data table', async () => {
    const ranges = serveAll()
    const { container } = renderApp('/dashboard')
    const u = userEvent.setup()
    const figure = await screen.findByRole('figure', { name: 'Sales chart, 7 days' })
    await waitFor(() => expect(container.querySelector('.recharts-wrapper')).not.toBeNull())
    expect(within(figure).getByText('Revenue over the last 7 days, from 14 Nov 2026 to 15 Nov 2026: ₹2,599 from 2 orders.')).toBeInTheDocument()
    expect(ranges).toEqual(['7d'])

    await u.click(screen.getByRole('button', { name: 'View as table' }))
    const table = await screen.findByRole('table', { name: 'Revenue and orders per day' })
    expect(within(table).getByRole('rowheader', { name: '15 Nov 2026' })).toBeInTheDocument()
    expect(within(table).getAllByText('₹2,599', { selector: 'td' })).toHaveLength(2) // the day and the total row

    await u.click(screen.getByRole('button', { name: '12 months' }))
    expect(screen.getByRole('button', { name: '12 months' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(ranges).toEqual(['7d', '12m']))
    expect(await screen.findByRole('table', { name: 'Revenue and orders per month' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'November 2026' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'View as chart' }))
    await waitFor(() => expect(container.querySelector('.recharts-wrapper')).not.toBeNull())
  })

  it('lists the best sellers of the selected period', async () => {
    serveAll()
    renderApp('/dashboard')
    expect(await screen.findByText('Chikankari Kurti')).toBeInTheDocument()
    expect(screen.getByText('9 sold · ₹8,991')).toBeInTheDocument()
  })

  it('lists recent orders linking to the order and low stock linking to inventory', async () => {
    serveAll()
    renderApp('/dashboard')
    const orders = await screen.findByRole('table', { name: 'Most recent orders' })
    expect(within(orders).getByRole('link', { name: 'MD-20261120-48213' })).toHaveAttribute('href', '/orders/31')
    expect(within(orders).getByText('₹2,148')).toBeInTheDocument()
    expect(await screen.findByText('2 left')).toBeInTheDocument()
    expect(screen.getByText('Out of stock', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rose Dupatta' })).toHaveAttribute('href', '/inventory')
    expect(screen.getByText(/and 5 more/)).toBeInTheDocument()
  })

  it('shows empty states when there is nothing to report', async () => {
    server.use(
      http.get(`${API}/admin/dashboard/summary`, () => ok({ ...summary, totalOrders: 0, lowStockVariants: 0, lowStockProducts: 0 })),
      http.get(`${API}/admin/dashboard/sales`, () => ok(sales('7d', { points: [{ period: '2026-11-15', revenue: 0, orders: 0 }], totalRevenue: 0, totalOrders: 0, topProducts: [] }))),
      http.get(`${API}/admin/dashboard/recent-orders`, () => ok([])),
      http.get(`${API}/admin/inventory/low-stock`, () => ok(page([]))),
    )
    renderApp('/dashboard')
    expect(await screen.findByText('No sales in this period')).toBeInTheDocument()
    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
    expect(await screen.findByText('Stock levels are healthy')).toBeInTheDocument()
    expect(screen.getByText('No sales in this period.')).toBeInTheDocument()
  })

  it('shows an error banner per section and retries only that section', async () => {
    let summaryCalls = 0
    server.use(
      http.get(`${API}/admin/dashboard/summary`, () => {
        summaryCalls++
        return summaryCalls === 1 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong on the server.') : ok(summary)
      }),
      http.get(`${API}/admin/dashboard/sales`, () => ok(sales())),
      http.get(`${API}/admin/dashboard/recent-orders`, () => ok(recent)),
      http.get(`${API}/admin/inventory/low-stock`, () => ok(page([]))),
    )
    renderApp('/dashboard')
    const figures = await screen.findByRole('region', { name: 'Key figures' })
    expect(await within(figures).findByRole('alert')).toHaveTextContent('Something went wrong on the server.')
    expect(await screen.findByRole('table', { name: 'Most recent orders' })).toBeInTheDocument()
    await userEvent.click(within(figures).getByRole('button', { name: 'Try again' }))
    expect(await within(figures).findByText('₹12,50,000')).toBeInTheDocument()
  })
})

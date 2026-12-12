import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { SelectField, TextField } from '../../../components/common/fields'
import { StatusBadge, statusLabel } from '../../../components/common/StatusBadge'
import { Button, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { ordersApi } from '../api'
import { dateRangeError, ORDER_STATUSES, paymentMethodLabel, showPaymentStatus } from '../logic'
import type { AdminOrderRow, OrderStatus } from '../types'

export default function OrdersPage() {
  useDocumentTitle('Orders')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<OrderStatus | ''>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)

  const rangeError = dateRangeError(from, to)
  // An impossible range is never sent: the query waits until the dates make sense again.
  const query = useQuery((signal) => ordersApi.list({ q, status, from, to, page, size }, signal), JSON.stringify({ q, status, from, to, page, size }), !rangeError)
  const data = query.data

  const filtersActive = Boolean(q || status || from || to)

  const columns: Column<AdminOrderRow>[] = [
    {
      key: 'order',
      header: 'Order',
      cell: (r) => (
        <Link to={`/orders/${r.id}`} className="font-medium text-charcoal underline-offset-4 hover:underline">
          {r.orderNumber}
        </Link>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-charcoal">{r.customerName ?? '–'}</p>
          {r.customerEmail ? <p className="truncate text-xs text-muted">{r.customerEmail}</p> : null}
        </div>
      ),
    },
    { key: 'placed', header: 'Placed', cell: (r) => <span className="text-muted">{formatDateTime(r.placedAt)}</span>, hideOnMobile: true },
    { key: 'items', header: 'Items', align: 'right', cell: (r) => r.itemCount, hideOnMobile: true },
    { key: 'total', header: 'Total', align: 'right', cell: (r) => <span className="font-medium text-charcoal">{formatMoney(r.total)}</span> },
    {
      key: 'payment',
      header: 'Payment',
      hideOnMobile: true,
      cell: (r) => (
        <div className="space-y-0.5">
          <p className="text-xs text-muted">{paymentMethodLabel(r.paymentMethod)}</p>
          {showPaymentStatus(r.status) ? <StatusBadge status={r.paymentStatus} /> : null}
        </div>
      ),
    },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ]

  function resetPage<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v)
      setPage(0)
    }
  }

  function clearFilters() {
    setQ('')
    setStatus('')
    setFrom('')
    setTo('')
    setPage(0)
  }

  return (
    <>
      <PageHeader title="Orders" description="Review, confirm, ship and cancel customer orders. Newest orders first." />
      <AdminDataTable<AdminOrderRow>
        caption="Orders"
        columns={columns}
        rows={rangeError ? [] : data?.items}
        getRowId={(r) => r.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{ value: q, onChange: resetPage(setQ), placeholder: 'Order number, customer name, e-mail or phone', label: 'Search orders' }}
        filters={
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              label="Status"
              value={status}
              onChange={(e) => resetPage(setStatus)(e.target.value as OrderStatus | '')}
              className="w-44"
            >
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </SelectField>
            <TextField label="From" type="date" value={from} max={to || undefined} onChange={(e) => resetPage(setFrom)(e.target.value)} className="w-40" />
            <TextField label="To" type="date" value={to} min={from || undefined} onChange={(e) => resetPage(setTo)(e.target.value)} className="w-40" error={rangeError ?? undefined} />
            {filtersActive ? (
              <Button variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
        }
        filtersActive={filtersActive}
        pagination={
          data && !rangeError
            ? {
                page: data.page,
                size: data.size,
                totalItems: data.totalItems,
                totalPages: data.totalPages,
                onPageChange: setPage,
                onSizeChange: (s) => {
                  setSize(s)
                  setPage(0)
                },
              }
            : undefined
        }
        rowLabel={(r) => r.orderNumber}
        rowActions={() => [{ label: 'View', href: (r) => `/orders/${r.id}` }]}
        empty={{ title: 'No orders yet', message: 'Orders appear here as soon as customers check out.' }}
        emptyFiltered={{ title: 'No matching orders', message: 'Try a different search, status or date range.' }}
      />
    </>
  )
}

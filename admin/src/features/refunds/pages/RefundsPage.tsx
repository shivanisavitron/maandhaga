import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { SelectField } from '../../../components/common/fields'
import { statusLabel } from '../../../components/common/StatusBadge'
import { Button, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { refundsApi } from '../api'
import { CreateRefundDialog } from '../components/CreateRefundDialog'
import { RefundStatusBadge } from '../components/RefundSections'
import { refundMethodLabel, REFUND_STATUSES } from '../logic'
import type { Refund, RefundStatus } from '../types'

function asStatus(value: string | null): RefundStatus | '' {
  return REFUND_STATUSES.includes(value as RefundStatus) ? (value as RefundStatus) : ''
}

function asReturnId(value: string | null): number | undefined {
  const n = Number(value)
  return value && Number.isInteger(n) && n > 0 ? n : undefined
}

export default function RefundsPage() {
  useDocumentTitle('Refunds')
  const navigate = useNavigate()
  // Filters live in the URL so other screens can link here (`/refunds?returnId=14`, `/refunds?q=<order number>`).
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = asStatus(params.get('status'))
  const returnId = asReturnId(params.get('returnId'))
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [creating, setCreating] = useState(false)

  const query = useQuery((signal) => refundsApi.list({ q, status, returnId, page, size }, signal), JSON.stringify({ q, status, returnId, page, size }))
  const data = query.data
  const filtersActive = Boolean(q || status || returnId)

  function setFilter(key: 'q' | 'status', value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
    setPage(0)
  }

  const columns: Column<Refund>[] = [
    {
      key: 'refund',
      header: 'Refund',
      cell: (r) => (
        <Link to={`/refunds/${r.id}`} className="font-medium text-charcoal underline-offset-4 hover:underline">
          #{r.id}
        </Link>
      ),
    },
    {
      key: 'order',
      header: 'Order',
      cell: (r) => (
        <div className="space-y-0.5">
          <Link to={`/orders/${r.orderId}`} className="text-charcoal underline-offset-4 hover:underline">
            {r.orderNumber}
          </Link>
          <p className="text-xs text-muted">
            {r.returnId ? (
              <Link to={`/returns/${r.returnId}`} className="underline-offset-4 hover:underline">
                Return #{r.returnId}
              </Link>
            ) : (
              'Cancelled order'
            )}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      hideOnMobile: true,
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-charcoal">{r.customerName ?? '–'}</p>
          {r.customerEmail ? <p className="truncate text-xs text-muted">{r.customerEmail}</p> : null}
        </div>
      ),
    },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className="font-medium text-charcoal">{formatMoney(r.amount)}</span> },
    { key: 'method', header: 'Payout', hideOnMobile: true, cell: (r) => <span className="text-xs text-muted">{refundMethodLabel(r.offline)}</span> },
    { key: 'opened', header: 'Opened', hideOnMobile: true, cell: (r) => <span className="text-muted">{formatDateTime(r.createdAt)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <RefundStatusBadge status={r.status} /> },
  ]

  return (
    <>
      <PageHeader
        title="Refunds"
        description="Refunds for returned items and cancelled prepaid orders. Cash on delivery refunds are paid out by hand."
        actions={
          <Button icon="plus" onClick={() => setCreating(true)}>
            Create refund
          </Button>
        }
      />
      <AdminDataTable<Refund>
        caption="Refunds"
        columns={columns}
        rows={data?.items}
        getRowId={(r) => r.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{ value: q, onChange: (v) => setFilter('q', v), placeholder: 'Order number, customer name or e-mail', label: 'Search refunds' }}
        filters={
          <div className="flex flex-wrap items-end gap-3">
            <SelectField label="Status" value={status} onChange={(e) => setFilter('status', e.target.value)} className="w-44">
              <option value="">All statuses</option>
              {REFUND_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </SelectField>
            {returnId ? (
              <p className="flex h-10 items-center gap-2 rounded-sm bg-beige px-3 text-sm text-charcoal">
                Return #{returnId}
                <button
                  type="button"
                  aria-label="Remove the return filter"
                  className="text-muted hover:text-charcoal"
                  onClick={() => {
                    setParams(
                      (prev) => {
                        const next = new URLSearchParams(prev)
                        next.delete('returnId')
                        return next
                      },
                      { replace: true },
                    )
                    setPage(0)
                  }}
                >
                  ×
                </button>
              </p>
            ) : null}
            {filtersActive ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setParams({}, { replace: true })
                  setPage(0)
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        }
        filtersActive={filtersActive}
        pagination={
          data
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
        rowLabel={(r) => `refund ${r.id}`}
        rowActions={() => [{ label: 'Open', href: (r) => `/refunds/${r.id}` }]}
        empty={{
          title: 'No refunds yet',
          message: 'Refunds are opened from a received return, or for a cancelled order that was paid online.',
          action: (
            <Button variant="secondary" onClick={() => setCreating(true)}>
              Create refund
            </Button>
          ),
        }}
        emptyFiltered={{ title: 'No matching refunds', message: 'Try a different search or status.' }}
      />
      <CreateRefundDialog open={creating} onClose={() => setCreating(false)} onCreated={(refund) => navigate(`/refunds/${refund.id}`)} />
    </>
  )
}

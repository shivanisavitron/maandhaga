import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { SelectField } from '../../../components/common/fields'
import { statusLabel } from '../../../components/common/StatusBadge'
import { Button, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { returnsApi } from '../api'
import { ReturnStatusBadge } from '../components/ReturnStatusBadge'
import { RETURN_STATUSES, returnTypeLabel } from '../logic'
import type { AdminReturn, ReturnStatus } from '../types'

function asStatus(value: string | null): ReturnStatus | '' {
  return RETURN_STATUSES.includes(value as ReturnStatus) ? (value as ReturnStatus) : ''
}

export default function ReturnsPage() {
  useDocumentTitle('Returns')
  // Filters live in the URL so other screens can link here (`/returns?q=<order number>`, `/returns?status=REQUESTED`).
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = asStatus(params.get('status'))
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)

  const query = useQuery((signal) => returnsApi.list({ q, status, page, size }, signal), JSON.stringify({ q, status, page, size }))
  const data = query.data
  const filtersActive = Boolean(q || status)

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

  const columns: Column<AdminReturn>[] = [
    {
      key: 'request',
      header: 'Request',
      cell: (r) => (
        <div className="space-y-0.5">
          <Link to={`/returns/${r.id}`} className="font-medium text-charcoal underline-offset-4 hover:underline">
            #{r.id}
          </Link>
          <p className="text-xs text-muted">{returnTypeLabel(r.type)}</p>
        </div>
      ),
    },
    {
      key: 'item',
      header: 'Item',
      cell: (r) => (
        <div className="flex items-center gap-3">
          {r.imageUrl ? (
            <img src={r.imageUrl} alt="" width={36} height={48} loading="lazy" className="h-12 w-9 shrink-0 rounded-sm bg-beige object-cover" />
          ) : (
            <div className="h-12 w-9 shrink-0 rounded-sm bg-beige" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="max-w-56 truncate text-charcoal">{r.productName}</p>
            <p className="text-xs text-muted">
              {[r.size && `Size ${r.size}`, r.color].filter(Boolean).join(' · ')}
              {r.size || r.color ? ' · ' : ''}Qty {r.quantity}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'order',
      header: 'Order',
      hideOnMobile: true,
      cell: (r) => (
        <Link to={`/orders/${r.orderId}`} className="text-charcoal underline-offset-4 hover:underline">
          {r.orderNumber}
        </Link>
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
    { key: 'reason', header: 'Reason', hideOnMobile: true, cell: (r) => <span className="text-muted">{r.reasonLabel}</span> },
    { key: 'requested', header: 'Requested', hideOnMobile: true, cell: (r) => <span className="text-muted">{formatDateTime(r.createdAt)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <ReturnStatusBadge status={r.status} /> },
  ]

  return (
    <>
      <PageHeader title="Returns" description="Return and exchange requests from customers. Newest first." />
      <AdminDataTable<AdminReturn>
        caption="Return requests"
        columns={columns}
        rows={data?.items}
        getRowId={(r) => r.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{ value: q, onChange: (v) => setFilter('q', v), placeholder: 'Order number, customer, phone or product', label: 'Search returns' }}
        filters={
          <div className="flex flex-wrap items-end gap-3">
            <SelectField label="Status" value={status} onChange={(e) => setFilter('status', e.target.value)} className="w-44">
              <option value="">All statuses</option>
              {RETURN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </SelectField>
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
        rowLabel={(r) => `request ${r.id}`}
        rowActions={() => [{ label: 'Review', href: (r) => `/returns/${r.id}` }]}
        empty={{ title: 'No return requests yet', message: 'Requests appear here when customers ask to return or exchange a delivered item.' }}
        emptyFiltered={{ title: 'No matching requests', message: 'Try a different search or status.' }}
      />
    </>
  )
}

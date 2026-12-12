import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminDataTable, type Column, type SortState } from '../../../components/common/AdminDataTable'
import { SelectField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDate, formatMoney } from '../../../utils/format'
import { customersApi } from '../api'
import type { CustomerListItem, CustomerStatus } from '../types'

/** Sortable columns the API accepts (`createdAt|name|email|lastLoginAt`). */
function sortParam(sort: SortState | null): string | undefined {
  return sort ? `${sort.key},${sort.direction}` : undefined
}

export default function CustomersPage() {
  useDocumentTitle('Customers')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<CustomerStatus | ''>('')
  const [sort, setSort] = useState<SortState | null>(null)
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)

  const sortValue = sortParam(sort)
  const query = useQuery((signal) => customersApi.list({ q, status, sort: sortValue, page, size }, signal), JSON.stringify({ q, status, sortValue, page, size }))
  const data = query.data

  const columns: Column<CustomerListItem>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortKey: 'name',
      cell: (r) => (
        <div className="min-w-0">
          <Link to={`/customers/${r.id}`} className="block truncate font-medium text-charcoal underline-offset-4 hover:underline">
            {r.name}
          </Link>
          <p className="truncate text-xs text-muted">{r.email}</p>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', cell: (r) => <span className="text-muted">{r.phone ?? '–'}</span>, hideOnMobile: true },
    { key: 'orders', header: 'Orders', align: 'right', cell: (r) => r.orderCount },
    { key: 'ltv', header: 'Lifetime value', align: 'right', cell: (r) => <span className="font-medium text-charcoal">{formatMoney(r.lifetimeValue)}</span>, hideOnMobile: true },
    { key: 'lastLoginAt', header: 'Last sign-in', sortKey: 'lastLoginAt', cell: (r) => <span className="text-muted">{formatDate(r.lastLoginAt)}</span>, hideOnMobile: true },
    { key: 'createdAt', header: 'Joined', sortKey: 'createdAt', cell: (r) => <span className="text-muted">{formatDate(r.createdAt)}</span>, hideOnMobile: true },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} label={r.status === 'BLOCKED' ? 'Blocked' : 'Active'} /> },
  ]

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has an account in the shop, with their order history. Staff accounts are managed under Users." />
      <AdminDataTable<CustomerListItem>
        caption="Customers"
        columns={columns}
        rows={data?.items}
        getRowId={(r) => r.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        sort={sort}
        onSortChange={(s) => {
          setSort(s)
          setPage(0)
        }}
        search={{
          value: q,
          onChange: (v) => {
            setQ(v)
            setPage(0)
          },
          placeholder: 'Name, e-mail or phone',
          label: 'Search customers',
        }}
        filters={
          <SelectField
            label="Status"
            value={status}
            className="w-40"
            onChange={(e) => {
              setStatus(e.target.value as CustomerStatus | '')
              setPage(0)
            }}
          >
            <option value="">All customers</option>
            <option value="ACTIVE">Active</option>
            <option value="BLOCKED">Blocked</option>
          </SelectField>
        }
        filtersActive={Boolean(q || status)}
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
        rowLabel={(r) => r.name}
        rowActions={() => [{ label: 'View', href: (r) => `/customers/${r.id}` }]}
        empty={{ title: 'No customers yet', message: 'Customers appear here after they register in the shop.' }}
        emptyFiltered={{ title: 'No matching customers', message: 'Try a different search or status.' }}
      />
    </>
  )
}

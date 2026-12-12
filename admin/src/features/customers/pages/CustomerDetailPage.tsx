import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField } from '../../../components/common/fields'
import { StatusBadge, statusLabel } from '../../../components/common/StatusBadge'
import { Button, ButtonLink, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDate, formatDateTime, formatMoney } from '../../../utils/format'
import { ORDER_STATUSES, paymentMethodLabel } from '../../orders/logic'
import type { OrderStatus } from '../../orders/types'
import { customersApi } from '../api'
import type { CustomerAddress, CustomerDetail, CustomerOrder } from '../types'

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-sm border border-nude/50 bg-brand-white p-4">
      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1">
        <span className="font-serif text-2xl text-charcoal">{value}</span>
        {hint ? <span className="mt-0.5 block text-xs text-muted">{hint}</span> : null}
      </dd>
    </div>
  )
}

function AddressCard({ address }: { address: CustomerAddress }) {
  return (
    <li className="rounded-sm border border-nude/50 p-4 text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {address.type ? <span className="text-xs uppercase tracking-wider text-muted">{address.type.toLowerCase()}</span> : null}
        {address.isDefault ? <StatusBadge status="ACTIVE" label="Default" tone="info" /> : null}
      </div>
      <address className="space-y-0.5 not-italic text-charcoal">
        <p className="font-medium">{address.fullName}</p>
        <p>{address.line1}</p>
        {address.line2 ? <p>{address.line2}</p> : null}
        {address.landmark ? <p className="text-muted">Near {address.landmark}</p> : null}
        <p>
          {address.city}, {address.state} {address.pincode}
        </p>
        {address.phone ? <p className="text-muted">{address.phone}</p> : null}
      </address>
    </li>
  )
}

function CustomerOrders({ customerId }: { customerId: number }) {
  const [status, setStatus] = useState<OrderStatus | ''>('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const query = useQuery((signal) => customersApi.orders(customerId, { status, page, size }, signal), JSON.stringify({ customerId, status, page, size }))
  const data = query.data

  const columns: Column<CustomerOrder>[] = [
    {
      key: 'order',
      header: 'Order',
      cell: (r) => (
        <Link to={`/orders/${r.id}`} className="font-medium text-charcoal underline-offset-4 hover:underline">
          {r.orderNumber}
        </Link>
      ),
    },
    { key: 'placed', header: 'Placed', cell: (r) => <span className="text-muted">{formatDateTime(r.placedAt)}</span>, hideOnMobile: true },
    { key: 'items', header: 'Items', align: 'right', cell: (r) => r.itemCount, hideOnMobile: true },
    { key: 'total', header: 'Total', align: 'right', cell: (r) => <span className="font-medium text-charcoal">{formatMoney(r.totalAmount)}</span> },
    { key: 'payment', header: 'Payment', cell: (r) => <span className="text-muted">{paymentMethodLabel(r.paymentMethod)}</span>, hideOnMobile: true },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ]

  return (
    <section aria-labelledby="customer-orders-title" className="space-y-3">
      <h2 id="customer-orders-title" className="font-serif text-2xl text-charcoal">
        Orders
      </h2>
      <AdminDataTable<CustomerOrder>
        caption="Orders of this customer"
        columns={columns}
        rows={data?.items}
        getRowId={(r) => r.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        filters={
          <SelectField
            label="Status"
            value={status}
            className="w-48"
            onChange={(e) => {
              setStatus(e.target.value as OrderStatus | '')
              setPage(0)
            }}
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </SelectField>
        }
        filtersActive={Boolean(status)}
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
        rowLabel={(r) => r.orderNumber}
        rowActions={() => [{ label: 'View', href: (r) => `/orders/${r.id}` }]}
        empty={{ title: 'No orders yet', message: 'This customer has not placed an order.' }}
        emptyFiltered={{ title: 'No orders with this status' }}
      />
    </section>
  )
}

function DetailBody({ customer, onChanged }: { customer: CustomerDetail; onChanged: (next: CustomerDetail) => void }) {
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const blocked = customer.status === 'BLOCKED'

  async function toggle() {
    const next = await customersApi.setStatus(customer.id, blocked ? 'ACTIVE' : 'BLOCKED')
    onChanged(next)
    setConfirming(false)
    toast.success(blocked ? `${customer.name} can sign in again.` : `${customer.name} is blocked and signed out everywhere.`)
  }

  return (
    <>
      <PageHeader
        title={customer.name}
        description={customer.email}
        actions={
          <>
            <StatusBadge status={customer.status} label={blocked ? 'Blocked' : 'Active'} className="px-3 py-1 text-sm" />
            <Button variant={blocked ? 'secondary' : 'danger'} onClick={() => setConfirming(true)}>
              {blocked ? 'Unblock customer' : 'Block customer'}
            </Button>
          </>
        }
      />
      <div className="space-y-8">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Orders" value={String(customer.orderCount)} />
          <Stat label="Lifetime value" value={formatMoney(customer.lifetimeValue)} hint="Revenue from non-cancelled orders" />
          <Stat label="Last order" value={customer.lastOrderAt ? formatDate(customer.lastOrderAt) : 'None yet'} hint={customer.lastOrder?.orderNumber} />
          <Stat label="Customer since" value={formatDate(customer.createdAt)} hint={customer.lastLoginAt ? `Last sign-in ${formatDateTime(customer.lastLoginAt)}` : 'Never signed in'} />
        </dl>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Card className="p-5">
            <h2 className="font-serif text-2xl text-charcoal">Contact</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">E-mail</dt>
                <dd className="text-charcoal">
                  {customer.email} <span className="text-xs text-muted">{customer.emailVerified ? '(verified)' : '(not verified)'}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Phone</dt>
                <dd className="text-charcoal">{customer.phone ?? '–'}</dd>
              </div>
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="font-serif text-2xl text-charcoal">Addresses</h2>
            {customer.addresses.length === 0 ? (
              <EmptyState title="No saved addresses" />
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {customer.addresses.map((a) => (
                  <AddressCard key={a.id} address={a} />
                ))}
              </ul>
            )}
          </Card>
        </div>

        <CustomerOrders customerId={customer.id} />
      </div>

      <ConfirmDialog
        open={confirming}
        title={blocked ? 'Unblock this customer?' : 'Block this customer?'}
        confirmLabel={blocked ? 'Unblock' : 'Block customer'}
        danger={!blocked}
        onClose={() => setConfirming(false)}
        onConfirm={toggle}
      >
        {blocked ? (
          <p>
            <strong>{customer.name}</strong> will be able to sign in again. They will have to sign in with their password, because their earlier sessions stay closed.
          </p>
        ) : (
          <p>
            <strong>{customer.name}</strong> is signed out everywhere immediately and cannot sign in or place orders until you unblock them. Their existing orders are not affected.
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}

export default function CustomerDetailPage() {
  const { id } = useParams()
  const customerId = Number(id)
  const valid = Number.isInteger(customerId) && customerId > 0
  const query = useQuery((signal) => customersApi.get(customerId, signal), String(id), valid)
  const customer = query.data
  useDocumentTitle(customer ? customer.name : 'Customer')

  if (!valid) {
    return (
      <>
        <PageHeader title="Customer not found" description="That customer id is not valid." />
        <ButtonLink to="/customers" variant="secondary">
          Back to customers
        </ButtonLink>
      </>
    )
  }
  if (customer) return <DetailBody customer={customer} onChanged={query.setData} />
  return (
    <>
      <PageHeader title="Customer" />
      {query.error ? (
        <ErrorBanner message={query.error} onRetry={query.reload} />
      ) : (
        <div className="space-y-4" aria-busy="true" aria-label="Loading customer">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      )}
    </>
  )
}

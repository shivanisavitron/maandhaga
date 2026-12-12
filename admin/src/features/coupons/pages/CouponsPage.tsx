import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { errorCode, errorMessage } from '../../../api/errors'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { ButtonLink, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDate, formatMoney } from '../../../utils/format'
import { couponsApi } from '../api'
import { COUPON_STATUS_TONE, couponValueLabel, usageLabel } from '../logic'
import type { AdminCoupon } from '../types'

type EnabledFilter = '' | 'true' | 'false'

function validity(c: AdminCoupon): string {
  if (c.startsAt && c.expiresAt) return `${formatDate(c.startsAt)} to ${formatDate(c.expiresAt)}`
  if (c.startsAt) return `From ${formatDate(c.startsAt)}`
  if (c.expiresAt) return `Until ${formatDate(c.expiresAt)}`
  return 'No dates set'
}

export default function CouponsPage() {
  useDocumentTitle('Coupons')
  const toast = useToast()
  const [q, setQ] = useState('')
  const [enabled, setEnabled] = useState<EnabledFilter>('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<AdminCoupon | null>(null)

  const query = useQuery(
    (signal) => couponsApi.list({ q, enabled: enabled === '' ? undefined : enabled === 'true', page, size }, signal),
    JSON.stringify({ q, enabled, page, size }),
  )
  const data = query.data

  function replace(updated: AdminCoupon) {
    if (!data) return
    query.setData({ ...data, items: data.items.map((c) => (c.id === updated.id ? updated : c)) })
  }

  async function toggle(c: AdminCoupon) {
    setBusyId(c.id)
    try {
      const updated = await couponsApi.setEnabled(c.id, !c.enabled)
      replace(updated)
      // With an enabled/disabled filter on, the row may no longer belong in the list.
      if (enabled !== '') query.reload()
      toast.success(updated.enabled ? `${updated.code} is enabled.` : `${updated.code} is disabled.`)
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change the coupon.'))
    } finally {
      setBusyId(null)
    }
  }

  async function remove() {
    if (!deleting) return
    try {
      await couponsApi.remove(deleting.id)
    } catch (e) {
      if (errorCode(e) === 'COUPON_IN_USE') throw new Error('This coupon has already been used on orders, so it cannot be deleted. Disable it instead and it stops working immediately.')
      throw e
    }
    toast.success(`${deleting.code} was deleted.`)
    setDeleting(null)
    query.reload()
  }

  const columns: Column<AdminCoupon>[] = [
    {
      key: 'code',
      header: 'Coupon',
      cell: (c) => (
        <div className="min-w-0">
          <p className="font-mono text-sm font-medium tracking-wide text-charcoal">{c.code}</p>
          {c.description ? <p className="max-w-64 truncate text-xs text-muted">{c.description}</p> : null}
        </div>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      cell: (c) => (
        <div>
          <p className="text-charcoal">{couponValueLabel(c, formatMoney)}</p>
          {c.minOrderAmount ? <p className="text-xs text-muted">Min. order {formatMoney(c.minOrderAmount)}</p> : null}
        </div>
      ),
    },
    { key: 'validity', header: 'Valid', cell: (c) => <span className="text-muted">{validity(c)}</span>, hideOnMobile: true },
    { key: 'usage', header: 'Used', align: 'right', cell: (c) => <span className="text-charcoal">{usageLabel(c)}</span>, hideOnMobile: true },
    { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.status} tone={COUPON_STATUS_TONE[c.status]} /> },
    {
      key: 'enabled',
      header: 'Enabled',
      align: 'center',
      cell: (c) => (
        <input
          type="checkbox"
          role="switch"
          aria-label={`Enable ${c.code}`}
          checked={c.enabled}
          disabled={busyId === c.id}
          onChange={() => toggle(c)}
          className="size-4 cursor-pointer accent-charcoal disabled:cursor-wait"
        />
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Coupons"
        description="Discount codes customers enter in their cart. The server checks every rule again at checkout."
        actions={
          <ButtonLink to="/coupons/new" icon="plus">
            New coupon
          </ButtonLink>
        }
      />
      <AdminDataTable<AdminCoupon>
        caption="Coupons"
        columns={columns}
        rows={data?.items}
        getRowId={(c) => c.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{
          value: q,
          onChange: (v) => {
            setQ(v)
            setPage(0)
          },
          placeholder: 'Search code or description',
          label: 'Search coupons',
        }}
        filters={
          <SelectField
            label="Availability"
            value={enabled}
            className="w-44"
            onChange={(e) => {
              setEnabled(e.target.value as EnabledFilter)
              setPage(0)
            }}
          >
            <option value="">All coupons</option>
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </SelectField>
        }
        filtersActive={Boolean(q) || enabled !== ''}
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
        rowLabel={(c) => c.code}
        rowActions={() => [
          { label: 'Edit', href: (c) => `/coupons/${c.id}/edit` },
          { label: 'Delete', danger: true, onClick: (c) => setDeleting(c) },
        ]}
        empty={{
          title: 'No coupons yet',
          message: 'Create a code to offer a percentage or fixed discount.',
          action: (
            <ButtonLink to="/coupons/new" icon="plus">
              New coupon
            </ButtonLink>
          ),
        }}
        emptyFiltered={{ title: 'No matching coupons', message: 'Try a different search or availability.' }}
      />
      <ConfirmDialog open={deleting !== null} title="Delete coupon?" confirmLabel="Delete coupon" danger onClose={() => setDeleting(null)} onConfirm={remove}>
        <p>
          <strong className="font-mono">{deleting?.code}</strong> will be removed for good. Carts that have it applied simply lose the discount. A coupon that was already used on an
          order cannot be deleted; disable it instead.
        </p>
      </ConfirmDialog>
    </>
  )
}

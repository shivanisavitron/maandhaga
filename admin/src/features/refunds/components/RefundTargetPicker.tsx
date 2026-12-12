import { useId, useState } from 'react'
import { SearchInput } from '../../../components/common/fields'
import { ErrorBanner, Skeleton } from '../../../components/common/ui'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { ordersApi } from '../../orders/api'
import { returnsApi } from '../../returns/api'
import { canCreateRefund } from '../../returns/logic'
import { targetKey, type RefundTarget } from '../targets'

interface Props {
  kind: RefundTarget['kind']
  selected: RefundTarget | null
  onSelect: (t: RefundTarget) => void
}

/** Candidates of a refund: received returns without a refund, or cancelled orders that were paid online. */
export function RefundTargetPicker({ kind, selected, onSelect }: Props) {
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search, 300)
  const groupId = useId()
  const query = useQuery<RefundTarget[]>(
    async (signal) => {
      if (kind === 'return') {
        // A closed request can still be owed a refund, so both end states are searched.
        const [received, closed] = await Promise.all([
          returnsApi.list({ q, status: 'RECEIVED', page: 0, size: 50 }, signal),
          returnsApi.list({ q, status: 'CLOSED', page: 0, size: 50 }, signal),
        ])
        return [...received.items, ...closed.items]
          .filter(canCreateRefund)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((ret) => ({ kind: 'return' as const, ret }))
      }
      const orders = await ordersApi.list({ q, status: 'CANCELLED', page: 0, size: 50 }, signal)
      return orders.items.filter((o) => o.paymentMethod === 'ONLINE').map((order) => ({ kind: 'order' as const, order }))
    },
    `${kind}:${q}`,
  )
  const items = query.data
  const name = kind === 'return' ? 'Received returns' : 'Cancelled prepaid orders'

  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={setSearch} label={kind === 'return' ? 'Search returns' : 'Search orders'} placeholder={kind === 'return' ? 'Order number, customer or product' : 'Order number, customer, e-mail or phone'} />
      {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
      {!items && !query.error ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : null}
      {items ? (
        items.length === 0 ? (
          <p className="rounded-sm bg-beige/50 px-3 py-4 text-center text-sm text-muted">
            {kind === 'return'
              ? 'No received return is waiting for a refund. Mark a return as received first, or check that it has no refund yet.'
              : 'No cancelled prepaid order matches. Cancelled cash on delivery orders never collected any money, so they have nothing to refund.'}
          </p>
        ) : (
          <fieldset className="max-h-64 space-y-1.5 overflow-y-auto">
            <legend className="sr-only">{name}</legend>
            {items.map((t) => {
              const checked = selected !== null && targetKey(selected) === targetKey(t)
              return (
                <label key={targetKey(t)} className={`flex cursor-pointer items-start gap-3 rounded-sm border px-3 py-2.5 text-sm transition-colors duration-150 hover:bg-beige/40 ${checked ? 'border-charcoal bg-beige/40' : 'border-nude/60'}`}>
                  <input type="radio" name={groupId} checked={checked} onChange={() => onSelect(t)} className="mt-1 size-4 shrink-0 accent-charcoal" />
                  {t.kind === 'return' ? (
                    <span className="min-w-0">
                      <span className="block font-medium text-charcoal">
                        Return #{t.ret.id} · {t.ret.orderNumber}
                      </span>
                      <span className="block truncate text-muted">
                        {t.ret.productName} · Qty {t.ret.quantity} · {t.ret.customerName ?? t.ret.customerEmail ?? ''}
                      </span>
                    </span>
                  ) : (
                    <span className="min-w-0">
                      <span className="block font-medium text-charcoal">{t.order.orderNumber}</span>
                      <span className="block truncate text-muted">
                        {t.order.customerName ?? t.order.customerEmail ?? ''} · {formatMoney(t.order.total)} · placed {formatDateTime(t.order.placedAt)}
                      </span>
                    </span>
                  )}
                </label>
              )
            })}
          </fieldset>
        )
      ) : null}
    </div>
  )
}

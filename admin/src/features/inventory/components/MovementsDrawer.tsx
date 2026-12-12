import { useState } from 'react'
import { Overlay } from '../../../components/common/Overlay'
import { Pagination } from '../../../components/common/Pagination'
import { StatusBadge, type BadgeTone } from '../../../components/common/StatusBadge'
import { EmptyState, ErrorBanner, Skeleton } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import type { InventoryRow, MovementType } from '../../../types/catalog'
import { formatDateTime } from '../../../utils/format'
import { inventoryApi } from '../api'

const TONE: Record<MovementType, BadgeTone> = { ADJUST: 'info', RESTOCK: 'success', RELEASE: 'success', RESERVE: 'warning', COMMIT: 'neutral' }
const LABEL: Record<MovementType, string> = { ADJUST: 'Adjustment', RESTOCK: 'Restock', RELEASE: 'Released', RESERVE: 'Reserved', COMMIT: 'Sold' }

function signed(type: MovementType, quantity: number): string {
  if (type === 'ADJUST') return quantity > 0 ? `+${quantity}` : String(quantity)
  if (type === 'COMMIT' || type === 'RESERVE') return `−${quantity}`
  return `+${quantity}`
}

function MovementsList({ variantId }: { variantId: number }) {
  const [page, setPage] = useState(0)
  const size = 20
  const query = useQuery((signal) => inventoryApi.movements(variantId, page, size, signal), `${variantId}:${page}`)
  const data = query.data
  return (
    <div>
      {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
      {query.loading && !data ? (
        <div className="space-y-3" aria-label="Loading history">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : null}
      {data && data.items.length === 0 ? <EmptyState title="No stock movements yet" message="Every change to this variant's stock is recorded here." /> : null}
      {data && data.items.length > 0 ? (
        <ol className="divide-y divide-nude/40">
          {data.items.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <StatusBadge status={m.type} label={LABEL[m.type]} tone={TONE[m.type]} />
                <p className="mt-1.5 text-sm text-charcoal">{m.note || m.reference || '–'}</p>
                {m.note && m.reference ? <p className="text-xs text-muted">Ref {m.reference}</p> : null}
                <p className="mt-0.5 text-xs text-muted">
                  {formatDateTime(m.createdAt)}
                  {m.actorUserId ? ` · user #${m.actorUserId}` : ''}
                </p>
              </div>
              <span className="shrink-0 font-medium tabular-nums text-charcoal" aria-label={`${m.quantity} units`}>
                {signed(m.type, m.quantity)}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {data && data.totalItems > 0 ? (
        <div className="-mx-6 mt-3">
          <Pagination page={data.page} size={data.size} totalItems={data.totalItems} totalPages={data.totalPages} onPageChange={setPage} />
        </div>
      ) : null}
    </div>
  )
}

export function MovementsDrawer({ row, onClose }: { row: InventoryRow | null; onClose: () => void }) {
  return (
    <Overlay
      open={row !== null}
      onClose={onClose}
      variant="drawer"
      title="Stock history"
      description={row ? `${row.productName} · ${row.sizeLabel} / ${row.colorName} · ${row.sku}` : undefined}
    >
      {row ? <MovementsList key={row.variantId} variantId={row.variantId} /> : null}
    </Overlay>
  )
}

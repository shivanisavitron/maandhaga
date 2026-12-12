import { useState } from 'react'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { CheckboxField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import type { InventoryRow } from '../../../types/catalog'
import { formatDateTime } from '../../../utils/format'
import { inventoryApi } from '../api'
import { AdjustStockDialog } from '../components/AdjustStockDialog'
import { MovementsDrawer } from '../components/MovementsDrawer'

export default function InventoryPage() {
  useDocumentTitle('Inventory')
  const [q, setQ] = useState('')
  const [lowStock, setLowStock] = useState(false)
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null)
  const [history, setHistory] = useState<InventoryRow | null>(null)

  const query = useQuery((signal) => inventoryApi.list({ q, lowStock, page, size }, signal), JSON.stringify({ q, lowStock, page, size }))
  const data = query.data

  const columns: Column<InventoryRow>[] = [
    {
      key: 'product',
      header: 'Product',
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-charcoal">{r.productName}</p>
          <p className="truncate font-mono text-xs text-muted">{r.sku}</p>
        </div>
      ),
    },
    { key: 'variant', header: 'Variant', cell: (r) => `${r.sizeLabel} / ${r.colorName}` },
    { key: 'onHand', header: 'On hand', align: 'right', cell: (r) => r.onHand },
    { key: 'reserved', header: 'Reserved', align: 'right', cell: (r) => r.reserved, hideOnMobile: true },
    { key: 'available', header: 'Available', align: 'right', cell: (r) => <span className="font-medium text-charcoal">{r.available}</span> },
    { key: 'threshold', header: 'Alert at', align: 'right', cell: (r) => r.effectiveThreshold, hideOnMobile: true },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        !r.variantActive ? <StatusBadge status="INACTIVE" label="Inactive" /> : r.available <= 0 ? <StatusBadge status="OUT_OF_STOCK" /> : r.lowStock ? <StatusBadge status="LOW_STOCK" /> : <StatusBadge status="ACTIVE" label="In stock" />,
    },
    { key: 'updated', header: 'Updated', cell: (r) => <span className="text-muted">{formatDateTime(r.updatedAt)}</span>, hideOnMobile: true },
  ]

  function onAdjusted(updated: InventoryRow) {
    query.setData({ ...(data ?? { items: [], page, size, totalItems: 0, totalPages: 0 }), items: (data?.items ?? []).map((r) => (r.variantId === updated.variantId ? updated : r)) })
    // The low-stock filter may now include or exclude the row.
    if (lowStock) query.reload()
  }

  return (
    <>
      <PageHeader title="Inventory" description="Stock on hand for every product variant. Adjust counts and review the history of changes." />
      <AdminDataTable<InventoryRow>
        caption="Inventory by variant"
        columns={columns}
        rows={data?.items}
        getRowId={(r) => r.variantId}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{
          value: q,
          onChange: (v) => {
            setQ(v)
            setPage(0)
          },
          placeholder: 'Search product, SKU base or variant SKU',
          label: 'Search inventory',
        }}
        filters={
          <CheckboxField
            label="Low stock only"
            checked={lowStock}
            onChange={(e) => {
              setLowStock(e.target.checked)
              setPage(0)
            }}
          />
        }
        filtersActive={Boolean(q) || lowStock}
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
        rowLabel={(r) => `${r.productName} ${r.sizeLabel} ${r.colorName}`}
        rowActions={(r) => [
          { label: 'Adjust', onClick: () => setAdjusting(r) },
          { label: 'History', onClick: () => setHistory(r) },
        ]}
        empty={{ title: 'No stock records', message: 'Variants appear here once products with sizes and colours are created.' }}
        emptyFiltered={{ title: 'No matching stock', message: lowStock ? 'Nothing is at or below its alert level for this search.' : 'Try a different search.' }}
      />
      <AdjustStockDialog row={adjusting} onClose={() => setAdjusting(null)} onSaved={onAdjusted} />
      <MovementsDrawer row={history} onClose={() => setHistory(null)} />
    </>
  )
}

import { useState } from 'react'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column, type RowAction } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { ButtonLink, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import type { AdminProductListItem, ProductStatus } from '../../../types/catalog'
import { formatDate, formatMoney } from '../../../utils/format'
import { categoriesApi } from '../../categories/api'
import { toCategoryRows } from '../../categories/tree'
import { productsApi } from '../api'

type Pending = { kind: 'archive' | 'delete'; product: AdminProductListItem }

export default function ProductsPage() {
  useDocumentTitle('Products')
  const toast = useToast()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<ProductStatus | ''>('')
  const [categoryId, setCategoryId] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [pending, setPending] = useState<Pending | null>(null)

  const categories = useQuery((signal) => categoriesApi.list(signal), 'categories')
  const params = { q, status, categoryId: categoryId ? Number(categoryId) : ('' as const), page, size }
  const query = useQuery((signal) => productsApi.list(params, signal), JSON.stringify(params))
  const data = query.data

  async function changeStatus(p: AdminProductListItem, next: ProductStatus, message: string) {
    try {
      await productsApi.setStatus(p.id, next)
      toast.success(message)
      query.reload()
    } catch (e) {
      toast.error(`${p.name}: ${errorMessage(e)}`)
    }
  }

  async function confirm() {
    if (!pending) return
    const { kind, product } = pending
    if (kind === 'archive') {
      await productsApi.setStatus(product.id, 'ARCHIVED')
      toast.success(`"${product.name}" archived.`)
    } else {
      const result = await productsApi.remove(product.id)
      toast.success(result.archived ? `"${product.name}" has orders, so it was archived instead of deleted.` : `"${product.name}" deleted.`)
    }
    setPending(null)
    if (kind === 'delete' && data && data.items.length === 1 && page > 0) setPage(page - 1)
    else query.reload()
  }

  const columns: Column<AdminProductListItem>[] = [
    {
      key: 'name',
      header: 'Product',
      cell: (p) => (
        <div className="flex items-center gap-3">
          {p.imageUrl ? (
            <img src={p.imageUrl} alt="" loading="lazy" className="size-12 shrink-0 rounded-sm bg-beige object-cover" />
          ) : (
            <span className="flex size-12 shrink-0 items-center justify-center rounded-sm bg-beige text-[10px] text-muted" aria-hidden="true">
              No image
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-charcoal">{p.name}</p>
            <p className="truncate font-mono text-xs text-muted">{p.skuBase}</p>
          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Category', cell: (p) => p.categoryName ?? '–', hideOnMobile: true },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      cell: (p) => (
        <div>
          <p className="font-medium text-charcoal">{formatMoney(p.salePrice)}</p>
          {p.mrp > p.salePrice ? (
            <p className="text-xs text-muted">
              <s>{formatMoney(p.mrp)}</s> · {p.discountPct}% off
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'In stock',
      align: 'right',
      cell: (p) => (p.variantCount === 0 ? <span className="text-muted">No variants</span> : p.totalAvailable <= 0 ? <StatusBadge status="OUT_OF_STOCK" /> : `${p.totalAvailable} (${p.variantCount} variants)`),
    },
    { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'flags',
      header: 'Tags',
      hideOnMobile: true,
      cell: (p) => {
        const tags = [p.featured && 'Featured', p.festive && 'Festive', p.newArrival && 'New'].filter(Boolean) as string[]
        return tags.length ? <span className="text-xs text-muted">{tags.join(' · ')}</span> : '–'
      },
    },
    { key: 'updated', header: 'Updated', cell: (p) => <span className="text-muted">{formatDate(p.updatedAt)}</span>, hideOnMobile: true },
  ]

  const actions: RowAction<AdminProductListItem>[] = [
    { label: 'Edit', href: (r) => `/products/${r.id}` },
    { label: 'Publish', hidden: (r) => r.status !== 'DRAFT', onClick: (r) => void changeStatus(r, 'ACTIVE', `"${r.name}" is now live.`) },
    { label: 'Archive', hidden: (r) => r.status === 'ARCHIVED', onClick: (r) => setPending({ kind: 'archive', product: r }) },
    { label: 'Restore', hidden: (r) => r.status !== 'ARCHIVED', onClick: (r) => void changeStatus(r, 'DRAFT', `"${r.name}" restored as a draft.`) },
    { label: 'Delete', danger: true, onClick: (r) => setPending({ kind: 'delete', product: r }) },
  ]

  return (
    <>
      <PageHeader
        title="Products"
        description="Everything you sell: prices, variants, images and visibility."
        actions={
          <ButtonLink to="/products/new" icon="plus">
            New product
          </ButtonLink>
        }
      />
      <AdminDataTable<AdminProductListItem>
        caption="Products"
        columns={columns}
        rows={data?.items}
        getRowId={(p) => p.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{
          value: q,
          onChange: (v) => {
            setQ(v)
            setPage(0)
          },
          placeholder: 'Search name, slug or SKU',
          label: 'Search products',
        }}
        filters={
          <>
            <SelectField
              label="Status"
              hideLabel
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as ProductStatus | '')
                setPage(0)
              }}
              className="w-40"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </SelectField>
            <SelectField
              label="Category"
              hideLabel
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                setPage(0)
              }}
              className="w-48"
            >
              <option value="">All categories</option>
              {toCategoryRows(categories.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {`${'– '.repeat(c.depth)}${c.name}`}
                </option>
              ))}
            </SelectField>
          </>
        }
        filtersActive={Boolean(q || status || categoryId)}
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
        rowLabel={(p) => p.name}
        rowActions={() => actions}
        empty={{
          title: 'No products yet',
          message: 'Add your first product to start selling.',
          action: (
            <ButtonLink to="/products/new" icon="plus">
              New product
            </ButtonLink>
          ),
        }}
      />

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === 'delete' ? 'Delete product?' : 'Archive product?'}
        confirmLabel={pending?.kind === 'delete' ? 'Delete product' : 'Archive product'}
        danger={pending?.kind === 'delete'}
        onConfirm={confirm}
        onClose={() => setPending(null)}
      >
        {pending?.kind === 'delete' ? (
          <>
            <p>
              <strong>{pending.product.name}</strong> will be deleted permanently.
            </p>
            <p className="text-muted">If customers have ordered it, it is archived instead so order history stays intact.</p>
          </>
        ) : (
          <>
            <p>
              <strong>{pending?.product.name}</strong> will be hidden from the shop. You can restore it later.
            </p>
          </>
        )}
      </ConfirmDialog>
    </>
  )
}

import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, Card, EmptyState, IconButton, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { ListSkeleton, LoadError } from '../../settings/shared/LoadState'
import { moveItem } from '../../settings/shared/order'
import { ReorderButtons } from '../../settings/shared/reorder'
import { Switch } from '../../settings/shared/Switch'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { collectionsApi, requestFrom, type Collection } from '../api'
import { CollectionFormDialog } from '../components/CollectionFormDialog'
import { CollectionProductsDialog } from '../components/CollectionProductsDialog'

export default function CollectionsPage() {
  useDocumentTitle('Collections')
  const toast = useToast()
  const query = useApiQuery((signal) => collectionsApi.list(signal), 'collections')
  const [editing, setEditing] = useState<Collection | null | undefined>(undefined)
  const [managing, setManaging] = useState<Collection | null>(null)
  const [deleting, setDeleting] = useState<Collection | null>(null)
  const [busy, setBusy] = useState<number | 'order' | null>(null)
  const items = query.data ?? []

  async function move(index: number, delta: -1 | 1) {
    setBusy('order')
    try {
      query.setData(await collectionsApi.reorder(moveItem(items, index, delta).map((c) => c.id)))
      toast.success('Order saved.')
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function toggleActive(c: Collection, active: boolean) {
    setBusy(c.id)
    try {
      const saved = await collectionsApi.update(c.id, requestFrom(c, { active }))
      query.setData(items.map((x) => (x.id === c.id ? saved : x)))
      toast.success(active ? `${c.name} is active.` : `${c.name} is hidden.`)
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    await collectionsApi.remove(deleting.id)
    toast.success('Collection deleted.')
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader
        title="Collections"
        description="Hand-picked groups of products, for example a festive edit. Choose the products and their order."
        actions={
          <Button icon="plus" onClick={() => setEditing(null)}>
            Add collection
          </Button>
        }
      />
      {query.error && !query.data ? <LoadError error={query.error} onRetry={query.reload} /> : null}
      {query.loading && !query.data ? <ListSkeleton /> : null}
      {query.data && items.length === 0 ? (
        <Card>
          <EmptyState
            title="No collections yet"
            message="Create a collection, then add products to it."
            action={
              <Button icon="plus" onClick={() => setEditing(null)}>
                Add collection
              </Button>
            }
          />
        </Card>
      ) : null}
      {items.length > 0 ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-nude/30" aria-label="Collections in display order">
            {items.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 p-4">
                {c.imageUrl ? (
                  <img src={c.imageUrl} alt="" width={64} height={64} loading="lazy" className="size-16 shrink-0 rounded-sm border border-nude/50 bg-beige object-cover" />
                ) : (
                  <span aria-hidden="true" className="size-16 shrink-0 rounded-sm border border-dashed border-nude bg-beige/40" />
                )}
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium text-charcoal">{c.name}</p>
                  <p className="truncate text-sm text-muted">/{c.slug}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>
                      {c.productCount} {c.productCount === 1 ? 'product' : 'products'}
                    </span>
                    <StatusBadge status={c.active ? 'ACTIVE' : 'INACTIVE'} label={c.active ? 'Active' : 'Hidden'} />
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button variant="secondary" size="sm" aria-label={`Products of ${c.name}`} onClick={() => setManaging(c)}>
                    Products
                  </Button>
                  <Switch checked={c.active} label={`Active: ${c.name}`} disabled={busy === c.id} onChange={(v) => void toggleActive(c, v)} />
                  <ReorderButtons index={i} count={items.length} name={c.name} busy={busy === 'order'} onMove={(d) => void move(i, d)} />
                  <IconButton icon="edit" label={`Edit ${c.name}`} onClick={() => setEditing(c)} />
                  <IconButton icon="trash" label={`Delete ${c.name}`} className="text-danger" onClick={() => setDeleting(c)} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <CollectionFormDialog item={editing} onClose={() => setEditing(undefined)} onSaved={query.reload} />
      <CollectionProductsDialog collection={managing} onClose={() => setManaging(null)} onSaved={query.reload} />
      <ConfirmDialog open={deleting !== null} title="Delete collection?" confirmLabel="Delete collection" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          <strong>{deleting?.name}</strong> and its product list will be removed. The products themselves stay in the catalogue.
        </p>
      </ConfirmDialog>
    </>
  )
}

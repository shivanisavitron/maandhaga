import { useMemo, useState } from 'react'
import { useToast } from '../../../app/hooks'
import { SearchInput } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, EmptyState, ErrorBanner, IconButton, Notice, Spinner } from '../../../components/common/ui'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { productsApi } from '../../products/api'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { LoadError } from '../../settings/shared/LoadState'
import { moveItem } from '../../settings/shared/order'
import { ReorderButtons } from '../../settings/shared/reorder'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { collectionsApi, type Collection, type CollectionProduct } from '../api'

interface Member {
  productId: number
  name: string
  status: CollectionProduct['status']
}

function Body({ collection, onClose, onSaved }: { collection: Collection; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const current = useApiQuery((signal) => collectionsApi.products(collection.id, signal), `collection-products-${collection.id}`)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [term, setTerm] = useState('')
  const debounced = useDebouncedValue(term, 300)
  const search = useApiQuery((signal) => productsApi.list({ q: debounced, size: 8, page: 0 }, signal), `collection-product-search-${debounced}`)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The saved membership, in order. Edits live in `members` (null until the first edit).
  const initial = useMemo<Member[] | null>(
    () => (current.data ? [...current.data].sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({ productId: p.productId, name: p.name, status: p.status })) : null),
    [current.data],
  )
  const list = members ?? initial ?? []
  const memberIds = new Set(list.map((m) => m.productId))
  const dirty = members !== null && initial !== null && JSON.stringify(members.map((m) => m.productId)) !== JSON.stringify(initial.map((m) => m.productId))
  const hidden = list.filter((m) => m.status !== 'ACTIVE').length

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await collectionsApi.setProducts(collection.id, list.map((m) => m.productId))
      toast.success(`${collection.name} products saved.`)
      onSaved()
      onClose()
    } catch (e) {
      setError(cmsErrorMessage(e))
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section aria-labelledby="coll-members">
        <h3 id="coll-members" className="mb-2 font-serif text-xl text-charcoal">
          In this collection ({list.length})
        </h3>
        {current.error ? <LoadError error={current.error} onRetry={current.reload} /> : null}
        {current.loading && !current.data ? <Spinner label="Loading products" /> : null}
        {initial !== null && list.length === 0 ? <EmptyState title="No products yet" message="Search on the right and add products." /> : null}
        {list.length > 0 ? (
          <ol className="divide-y divide-nude/30 rounded-sm border border-nude/50" aria-label="Products in this collection, in display order">
            {list.map((m, i) => (
              <li key={m.productId} className="flex items-center gap-2 p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-charcoal">{m.name}</p>
                  {m.status !== 'ACTIVE' ? <StatusBadge status={m.status} /> : null}
                </div>
                <ReorderButtons index={i} count={list.length} name={m.name} onMove={(d) => setMembers(moveItem(list, i, d))} />
                <IconButton icon="close" label={`Remove ${m.name}`} onClick={() => setMembers(list.filter((x) => x.productId !== m.productId))} />
              </li>
            ))}
          </ol>
        ) : null}
        {hidden > 0 ? (
          <div className="mt-3">
            <Notice tone="warning">
              {hidden} {hidden === 1 ? 'product is' : 'products are'} not active, so the storefront will not show {hidden === 1 ? 'it' : 'them'} yet.
            </Notice>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="coll-search">
        <h3 id="coll-search" className="mb-2 font-serif text-xl text-charcoal">
          Add products
        </h3>
        <SearchInput value={term} onChange={setTerm} label="Search products" placeholder="Search by name or SKU" />
        <div className="mt-3">
          {search.error ? <LoadError error={search.error} onRetry={search.reload} /> : null}
          {search.loading && !search.data ? <Spinner label="Searching" /> : null}
          {search.data && search.data.items.length === 0 ? <EmptyState title="No products found" message="Try another search." /> : null}
          {search.data && search.data.items.length > 0 ? (
            <ul className="divide-y divide-nude/30 rounded-sm border border-nude/50" aria-label="Search results">
              {search.data.items.map((p) => {
                const added = memberIds.has(p.id)
                return (
                  <li key={p.id} className="flex items-center gap-3 p-2.5">
                    {p.imageUrl ? <img src={p.imageUrl} alt="" width={40} height={50} loading="lazy" className="h-12 w-10 shrink-0 rounded-sm bg-beige object-cover" /> : <span className="h-12 w-10 shrink-0 rounded-sm bg-beige" aria-hidden="true" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-charcoal">{p.name}</p>
                      <p className="text-xs text-muted">{p.skuBase}</p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={added || initial === null}
                      aria-label={added ? `${p.name} is already added` : `Add ${p.name}`}
                      onClick={() => setMembers([...list, { productId: p.id, name: p.name, status: p.status }])}
                    >
                      {added ? 'Added' : 'Add'}
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>
      </section>

      <div className="space-y-3 border-t border-nude/50 pt-4 md:col-span-2">
        {error ? <ErrorBanner message={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={!dirty}>
            Save products
          </Button>
        </div>
      </div>
    </div>
  )
}

export function CollectionProductsDialog({ collection, onClose, onSaved }: { collection: Collection | null; onClose: () => void; onSaved: () => void }) {
  return (
    <Overlay open={collection !== null} onClose={onClose} title={collection ? `Products in ${collection.name}` : 'Products'} description="Order matters: the first product is shown first." size="xl">
      {collection ? <Body key={collection.id} collection={collection} onClose={onClose} onSaved={onSaved} /> : null}
    </Overlay>
  )
}

import { useMemo, useState } from 'react'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import type { Category } from '../../../types/catalog'
import { categoriesApi } from '../api'
import { CategoryFormDialog } from '../components/CategoryFormDialog'
import { toCategoryRows, type CategoryRow } from '../tree'

export default function CategoriesPage() {
  useDocumentTitle('Categories')
  const toast = useToast()
  const query = useQuery((signal) => categoriesApi.list(signal), 'categories')
  const [search, setSearch] = useState('')
  // undefined = dialog closed, null = creating, Category = editing.
  const [editing, setEditing] = useState<Category | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const rows = useMemo(() => {
    if (!query.data) return undefined
    const all = toCategoryRows(query.data)
    const q = search.trim().toLowerCase()
    return q ? all.filter((c) => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)) : all
  }, [query.data, search])

  const columns: Column<CategoryRow>[] = [
    {
      key: 'name',
      header: 'Category',
      cell: (c) => (
        <div className="flex items-center gap-3" style={{ paddingLeft: `${c.depth * 20}px` }}>
          {c.imageUrl ? (
            <img src={c.imageUrl} alt="" loading="lazy" className="size-9 shrink-0 rounded-sm bg-beige object-cover" />
          ) : (
            <span className="size-9 shrink-0 rounded-sm bg-beige" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-charcoal">{c.name}</p>
            {c.parentName ? <p className="truncate text-xs text-muted">in {c.parentName}</p> : null}
          </div>
        </div>
      ),
    },
    { key: 'slug', header: 'Slug', cell: (c) => <span className="text-muted">{c.slug}</span>, hideOnMobile: true },
    { key: 'count', header: 'Products', align: 'right', cell: (c) => c.productCount },
    { key: 'active', header: 'Status', cell: (c) => <StatusBadge status={c.active ? 'ACTIVE' : 'INACTIVE'} /> },
    { key: 'home', header: 'On home', cell: (c) => (c.showOnHome ? 'Yes' : '–'), hideOnMobile: true },
    { key: 'sort', header: 'Order', align: 'right', cell: (c) => c.sortOrder, hideOnMobile: true },
  ]

  async function confirmDelete() {
    if (!deleting) return
    await categoriesApi.remove(deleting.id)
    toast.success(`"${deleting.name}" deleted.`)
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader
        title="Categories"
        description="Organise products into categories and sub-categories."
        actions={
          <Button icon="plus" onClick={() => setEditing(null)}>
            New category
          </Button>
        }
      />
      <AdminDataTable<CategoryRow>
        caption="Categories"
        columns={columns}
        rows={rows}
        getRowId={(c) => c.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{ value: search, onChange: setSearch, placeholder: 'Search categories', label: 'Search categories' }}
        rowLabel={(c) => c.name}
        rowActions={(c) => [
          { label: 'Edit', onClick: () => setEditing(c) },
          { label: 'Delete', danger: true, onClick: () => setDeleting(c) },
        ]}
        empty={{
          title: 'No categories yet',
          message: 'Create a category before adding products.',
          action: (
            <Button icon="plus" onClick={() => setEditing(null)}>
              New category
            </Button>
          ),
        }}
      />

      <CategoryFormDialog open={editing !== undefined} category={editing ?? null} all={query.data ?? []} onClose={() => setEditing(undefined)} onSaved={query.reload} />

      <ConfirmDialog open={deleting !== null} title="Delete category?" confirmLabel="Delete category" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          <strong>{deleting?.name}</strong> will be removed permanently.
        </p>
        <p className="text-muted">A category that still has products or sub-categories cannot be deleted. Move them first.</p>
      </ConfirmDialog>
    </>
  )
}

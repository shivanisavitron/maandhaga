import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import type { ProductSize } from '../../../types/catalog'
import { applyServerErrors } from '../../../utils/forms'
import { sizesApi } from '../api'

const schema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(20, 'At most 20 characters'),
  sortOrder: z.string().refine((v) => v.trim() === '' || /^\d+$/.test(v.trim()), 'Use a whole number, 0 or more'),
})
type FormValues = z.infer<typeof schema>

function SizeForm({ size, onClose, onSaved }: { size: ProductSize | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { label: size?.label ?? '', sortOrder: size ? String(size.sortOrder) : '' },
  })

  async function onSubmit(v: FormValues) {
    setFormError(null)
    const input = { label: v.label.trim(), sortOrder: v.sortOrder.trim() === '' ? null : Number(v.sortOrder) }
    try {
      if (size) await sizesApi.update(size.id, input)
      else await sizesApi.create(input)
      toast.success(size ? 'Size updated.' : 'Size added.')
      onSaved()
      onClose()
    } catch (e) {
      setFormError(applyServerErrors(e, setError, ['label', 'sortOrder'], { SIZE_EXISTS: 'label' }))
    }
  }

  return (
    <>
      <form id="size-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        <TextField label="Label" required hint="For example S, M, XL or FREE. Stored in capitals." error={errors.label?.message} {...register('label')} />
        <TextField label="Sort order" inputMode="numeric" hint="Lower numbers come first. Leave blank to add it at the end." error={errors.sortOrder?.message} {...register('sortOrder')} />
      </form>
      <div className="mt-6 flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" form="size-form" loading={isSubmitting}>
          {size ? 'Save changes' : 'Add size'}
        </Button>
      </div>
    </>
  )
}

export function SizesPanel() {
  const toast = useToast()
  const query = useQuery((signal) => sizesApi.list(signal), 'sizes')
  const [editing, setEditing] = useState<ProductSize | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<ProductSize | null>(null)

  const rows = query.data ? [...query.data].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)) : undefined
  const columns: Column<ProductSize>[] = [
    { key: 'label', header: 'Size', cell: (s) => <span className="font-medium text-charcoal">{s.label}</span> },
    { key: 'sort', header: 'Order', align: 'right', cell: (s) => s.sortOrder },
  ]

  async function confirmDelete() {
    if (!deleting) return
    await sizesApi.remove(deleting.id)
    toast.success(`Size ${deleting.label} deleted.`)
    setDeleting(null)
    query.reload()
  }

  return (
    <section aria-labelledby="sizes-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="sizes-heading" className="font-serif text-2xl text-charcoal">
          Sizes
        </h2>
        <Button icon="plus" size="sm" onClick={() => setEditing(null)}>
          Add size
        </Button>
      </div>
      <AdminDataTable<ProductSize>
        caption="Sizes"
        columns={columns}
        rows={rows}
        getRowId={(s) => s.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        rowLabel={(s) => `size ${s.label}`}
        rowActions={(s) => [
          { label: 'Edit', onClick: () => setEditing(s) },
          { label: 'Delete', danger: true, onClick: () => setDeleting(s) },
        ]}
        empty={{ title: 'No sizes yet', message: 'Add the sizes you sell, for example S, M and L.' }}
      />
      <Overlay open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? 'Edit size' : 'Add size'} size="sm">
        <SizeForm size={editing ?? null} onClose={() => setEditing(undefined)} onSaved={query.reload} />
      </Overlay>
      <ConfirmDialog open={deleting !== null} title="Delete size?" confirmLabel="Delete size" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          Size <strong>{deleting?.label}</strong> will be removed.
        </p>
        <p className="text-muted">A size that products still use cannot be deleted.</p>
      </ConfirmDialog>
    </section>
  )
}

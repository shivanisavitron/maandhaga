import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ColorDot } from '../../../components/common/ColorDot'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import type { ProductColor } from '../../../types/catalog'
import { applyServerErrors } from '../../../utils/forms'
import { colorsApi } from '../api'

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60, 'At most 60 characters'),
  hexCode: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Use the format #RRGGBB, for example #C0392B'),
})
type FormValues = z.infer<typeof schema>

function ColorForm({ color, onClose, onSaved }: { color: ProductColor | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: color?.name ?? '', hexCode: color?.hexCode ?? '#D8C3B0' },
  })
  const hex = watch('hexCode')
  const validHex = /^#[0-9A-Fa-f]{6}$/.test(hex.trim())

  async function onSubmit(v: FormValues) {
    setFormError(null)
    const input = { name: v.name.trim(), hexCode: v.hexCode.trim().toUpperCase() }
    try {
      if (color) await colorsApi.update(color.id, input)
      else await colorsApi.create(input)
      toast.success(color ? 'Colour updated.' : 'Colour added.')
      onSaved()
      onClose()
    } catch (e) {
      setFormError(applyServerErrors(e, setError, ['name', 'hexCode'], { COLOR_EXISTS: 'name' }))
    }
  }

  return (
    <>
      <form id="color-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        <TextField label="Name" required error={errors.name?.message} {...register('name')} />
        <div className="flex items-end gap-3">
          <TextField label="Colour code" required className="flex-1" hint="Hex format, #RRGGBB." error={errors.hexCode?.message} {...register('hexCode')} />
          <label className="mb-[1.6rem] flex flex-col gap-1.5">
            <span className="sr-only">Pick a colour</span>
            <input
              type="color"
              aria-label="Pick a colour"
              value={validHex ? hex.trim().toLowerCase() : '#d8c3b0'}
              onChange={(e) => setValue('hexCode', e.target.value.toUpperCase(), { shouldDirty: true, shouldValidate: true })}
              className="h-10 w-14 cursor-pointer rounded-sm border border-nude bg-brand-white p-1"
            />
          </label>
        </div>
      </form>
      <div className="mt-6 flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" form="color-form" loading={isSubmitting}>
          {color ? 'Save changes' : 'Add colour'}
        </Button>
      </div>
    </>
  )
}

export function ColorsPanel() {
  const toast = useToast()
  const query = useQuery((signal) => colorsApi.list(signal), 'colors')
  const [editing, setEditing] = useState<ProductColor | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<ProductColor | null>(null)

  const rows = query.data ? [...query.data].sort((a, b) => a.name.localeCompare(b.name)) : undefined
  const columns: Column<ProductColor>[] = [
    {
      key: 'name',
      header: 'Colour',
      cell: (c) => (
        <span className="inline-flex items-center gap-2.5 font-medium text-charcoal">
          <ColorDot hex={c.hexCode} size={18} />
          {c.name}
        </span>
      ),
    },
    { key: 'hex', header: 'Code', cell: (c) => <span className="font-mono text-xs text-muted">{c.hexCode}</span> },
  ]

  async function confirmDelete() {
    if (!deleting) return
    await colorsApi.remove(deleting.id)
    toast.success(`Colour ${deleting.name} deleted.`)
    setDeleting(null)
    query.reload()
  }

  return (
    <section aria-labelledby="colors-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="colors-heading" className="font-serif text-2xl text-charcoal">
          Colours
        </h2>
        <Button icon="plus" size="sm" onClick={() => setEditing(null)}>
          Add colour
        </Button>
      </div>
      <AdminDataTable<ProductColor>
        caption="Colours"
        columns={columns}
        rows={rows}
        getRowId={(c) => c.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        rowLabel={(c) => `colour ${c.name}`}
        rowActions={(c) => [
          { label: 'Edit', onClick: () => setEditing(c) },
          { label: 'Delete', danger: true, onClick: () => setDeleting(c) },
        ]}
        empty={{ title: 'No colours yet', message: 'Add the colours your products come in.' }}
      />
      <Overlay open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? 'Edit colour' : 'Add colour'} size="sm">
        <ColorForm color={editing ?? null} onClose={() => setEditing(undefined)} onSaved={query.reload} />
      </Overlay>
      <ConfirmDialog open={deleting !== null} title="Delete colour?" confirmLabel="Delete colour" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          Colour <strong>{deleting?.name}</strong> will be removed.
        </p>
        <p className="text-muted">A colour that products still use cannot be deleted.</p>
      </ConfirmDialog>
    </section>
  )
}

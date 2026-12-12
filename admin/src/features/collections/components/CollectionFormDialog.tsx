import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { CheckboxField, TextAreaField, TextField } from '../../../components/common/fields'
import { ImageField } from '../../../components/common/ImageField'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { collectionsApi, toRequest, validateCollection, type Collection, type CollectionErrors, type CollectionForm } from '../api'

const FIELDS = ['name', 'slug', 'description', 'imageUrl'] as const

function Form({ item, onClose, onSaved }: { item: Collection | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<CollectionForm>({
    name: item?.name ?? '',
    slug: item?.slug ?? '',
    description: item?.description ?? '',
    imageUrl: item?.imageUrl ?? '',
    active: item?.active ?? true,
  })
  const [errors, setErrors] = useState<CollectionErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function set<K extends keyof CollectionForm>(key: K, value: CollectionForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const found = validateCollection(form)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      if (item) await collectionsApi.update(item.id, toRequest(form))
      else await collectionsApi.create(toRequest(form))
      toast.success(item ? 'Collection saved.' : 'Collection added.')
      onSaved()
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, FIELDS, { SLUG_TAKEN: 'slug' })
      setErrors((prev) => ({ ...prev, ...split.fields }))
      setFormError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {formError ? <ErrorBanner message={formError} /> : null}
      <TextField label="Name" required value={form.name} maxLength={150} onChange={(e) => set('name', e.target.value)} error={errors.name} />
      <TextField
        label="Slug"
        value={form.slug}
        maxLength={170}
        onChange={(e) => set('slug', e.target.value)}
        error={errors.slug}
        hint={item ? 'Part of the collection address. Changing it breaks old links.' : 'Leave blank to create it from the name.'}
      />
      <TextAreaField label="Description" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} />
      <ImageField label="Cover image" value={form.imageUrl} onChange={(v) => set('imageUrl', v)} error={errors.imageUrl} />
      <CheckboxField label="Active" hint="Inactive collections are hidden from the storefront." checked={form.active} onChange={(e) => set('active', e.target.checked)} />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {item ? 'Save collection' : 'Add collection'}
        </Button>
      </div>
    </form>
  )
}

/** `item === undefined` closed, `null` create, otherwise edit. */
export function CollectionFormDialog({ item, onClose, onSaved }: { item: Collection | null | undefined; onClose: () => void; onSaved: () => void }) {
  return (
    <Overlay open={item !== undefined} onClose={onClose} title={item ? 'Edit collection' : 'Add collection'} size="md">
      <Form key={item?.id ?? 'new'} item={item ?? null} onClose={onClose} onSaved={onSaved} />
    </Overlay>
  )
}

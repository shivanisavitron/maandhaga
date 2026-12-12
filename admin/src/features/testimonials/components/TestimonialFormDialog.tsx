import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { ImageField } from '../../../components/common/ImageField'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { testimonialsApi, type Testimonial, type TestimonialForm } from '../api'
import { emptyTestimonial, formFrom, toRequest, validateTestimonial, type TestimonialErrors } from '../logic'

const FIELDS = ['customerName', 'location', 'quote', 'rating', 'avatarUrl'] as const

function Form({ item, onClose, onSaved }: { item: Testimonial | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<TestimonialForm>(() => (item ? formFrom(item) : emptyTestimonial))
  const [errors, setErrors] = useState<TestimonialErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function set<K extends keyof TestimonialForm>(key: K, value: TestimonialForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const found = validateTestimonial(form)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      if (item) await testimonialsApi.update(item.id, toRequest(form))
      else await testimonialsApi.create(toRequest(form))
      toast.success(item ? 'Testimonial saved.' : 'Testimonial added.')
      onSaved()
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, FIELDS)
      setErrors((prev) => ({ ...prev, ...split.fields }))
      setFormError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {formError ? <ErrorBanner message={formError} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Customer name" required value={form.customerName} maxLength={120} onChange={(e) => set('customerName', e.target.value)} error={errors.customerName} />
        <TextField label="Location" value={form.location} maxLength={120} onChange={(e) => set('location', e.target.value)} error={errors.location} hint="For example Pune." />
      </div>
      <TextAreaField label="Quote" required rows={4} value={form.quote} maxLength={1000} onChange={(e) => set('quote', e.target.value)} error={errors.quote} hint={`${form.quote.trim().length} / 1000`} />
      <SelectField label="Rating" required value={form.rating} onChange={(e) => set('rating', e.target.value)} error={errors.rating} className="max-w-40">
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {n} {n === 1 ? 'star' : 'stars'}
          </option>
        ))}
      </SelectField>
      <ImageField label="Photo" value={form.avatarUrl} onChange={(v) => set('avatarUrl', v)} error={errors.avatarUrl} hint="Optional round photo." />
      <CheckboxField label="Active" hint="Inactive testimonials are hidden from the storefront." checked={form.active} onChange={(e) => set('active', e.target.checked)} />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {item ? 'Save testimonial' : 'Add testimonial'}
        </Button>
      </div>
    </form>
  )
}

/** `item === undefined` closed, `null` create, otherwise edit. */
export function TestimonialFormDialog({ item, onClose, onSaved }: { item: Testimonial | null | undefined; onClose: () => void; onSaved: () => void }) {
  return (
    <Overlay open={item !== undefined} onClose={onClose} title={item ? 'Edit testimonial' : 'Add testimonial'} size="md">
      <Form key={item?.id ?? 'new'} item={item ?? null} onClose={onClose} onSaved={onSaved} />
    </Overlay>
  )
}

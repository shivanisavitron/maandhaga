import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { ImageField } from '../../../components/common/ImageField'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { bannersApi, PLACEMENTS, type Banner, type BannerPlacement, type TextPosition } from '../api'
import { emptyForm, formFrom, toRequest, validateBanner, type BannerErrors, type BannerForm } from '../logic'

const FIELDS = ['placement', 'title', 'subtitle', 'cta1Label', 'cta1Url', 'cta2Label', 'cta2Url', 'imageUrl', 'mobileImageUrl', 'textPosition', 'startsAt', 'endsAt'] as const

interface Props {
  /** `null` = create a new banner in `placement`. */
  banner: Banner | null
  placement: BannerPlacement
  onClose: () => void
  onSaved: (saved: Banner) => void
}

function BannerForm({ banner, placement, onClose, onSaved }: Props) {
  const toast = useToast()
  const [form, setForm] = useState<BannerForm>(() => (banner ? formFrom(banner) : emptyForm(placement)))
  const [errors, setErrors] = useState<BannerErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function set<K extends keyof BannerForm>(key: K, value: BannerForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const found = validateBanner(form)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      // Editing keeps the banner's position (sortOrder null = unchanged), unless it moved to another placement.
      const saved = banner ? await bannersApi.update(banner.id, toRequest(form, null)) : await bannersApi.create(toRequest(form, null))
      toast.success(banner ? 'Banner saved.' : 'Banner added.')
      onSaved(saved)
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, FIELDS)
      setErrors((prev) => ({ ...prev, ...split.fields }))
      setFormError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-5">
      {formError ? <ErrorBanner message={formError} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Placement" value={form.placement} onChange={(e) => set('placement', e.target.value as BannerPlacement)} error={errors.placement} hint={PLACEMENTS.find((p) => p.value === form.placement)?.hint}>
          {PLACEMENTS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </SelectField>
        <SelectField label="Text position" value={form.textPosition} onChange={(e) => set('textPosition', e.target.value as TextPosition)} error={errors.textPosition}>
          <option value="LEFT">Left</option>
          <option value="CENTER">Centre</option>
          <option value="RIGHT">Right</option>
        </SelectField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ImageField label="Desktop image" value={form.imageUrl} onChange={(v) => set('imageUrl', v)} error={errors.imageUrl} hint="Required. Wide image, shown on tablets and desktops." />
        <ImageField label="Mobile image" value={form.mobileImageUrl} onChange={(v) => set('mobileImageUrl', v)} error={errors.mobileImageUrl} hint="Optional. Falls back to the desktop image." />
      </div>
      <TextField label="Title" value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} maxLength={200} />
      <TextAreaField label="Subtitle" rows={2} value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} error={errors.subtitle} maxLength={300} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Button 1 label" value={form.cta1Label} onChange={(e) => set('cta1Label', e.target.value)} error={errors.cta1Label} maxLength={60} />
        <TextField label="Button 1 link" value={form.cta1Url} onChange={(e) => set('cta1Url', e.target.value)} error={errors.cta1Url} placeholder="/shop" hint="A site path, https link, mailto: or tel:." />
        <TextField label="Button 2 label" value={form.cta2Label} onChange={(e) => set('cta2Label', e.target.value)} error={errors.cta2Label} maxLength={60} />
        <TextField label="Button 2 link" value={form.cta2Url} onChange={(e) => set('cta2Url', e.target.value)} error={errors.cta2Url} placeholder="/shop?category=festive-collection" />
      </div>
      <fieldset className="rounded-sm border border-nude/50 p-4">
        <legend className="px-1 text-xs font-medium uppercase tracking-wider text-muted">Schedule (your local time)</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Starts" type="datetime-local" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} error={errors.startsAt} hint="Blank = live as soon as it is active." />
          <TextField label="Ends" type="datetime-local" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} error={errors.endsAt} hint="Blank = no end date." />
        </div>
      </fieldset>
      <CheckboxField label="Active" hint="Inactive banners are hidden from the storefront." checked={form.active} onChange={(e) => set('active', e.target.checked)} />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {banner ? 'Save banner' : 'Add banner'}
        </Button>
      </div>
    </form>
  )
}

export function BannerFormDialog({ open, ...props }: Props & { open: boolean }) {
  return (
    <Overlay open={open} onClose={props.onClose} title={props.banner ? 'Edit banner' : 'Add banner'} size="lg">
      {/* Remounted per banner so the form always starts from the banner being edited. */}
      <BannerForm key={props.banner?.id ?? 'new'} {...props} />
    </Overlay>
  )
}

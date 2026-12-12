import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { CheckboxField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { hasLimit, limitError, requestFrom, SECTION_LABELS, sectionsApi, type Section } from '../api'

type Field = 'title' | 'subtitle' | 'config'

function SectionForm({ section, onClose, onSaved }: { section: Section; onClose: () => void; onSaved: (s: Section) => void }) {
  const toast = useToast()
  const limit = hasLimit(section)
  const [title, setTitle] = useState(section.title ?? '')
  const [subtitle, setSubtitle] = useState(section.subtitle ?? '')
  const [visible, setVisible] = useState(section.visible)
  const [limitText, setLimitText] = useState(limit ? String(section.config?.limit ?? '') : '')
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const found: Partial<Record<Field, string>> = {}
    if (title.trim().length > 200) found.title = 'At most 200 characters'
    if (subtitle.trim().length > 300) found.subtitle = 'At most 300 characters'
    if (limit) {
      const m = limitError(limitText)
      if (m) found.config = m
    }
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const config = limit ? { ...(section.config ?? {}), limit: Number(limitText.trim()) } : { ...(section.config ?? {}) }
      const saved = await sectionsApi.update(section.id, requestFrom(section, { title: title.trim(), subtitle: subtitle.trim(), visible, config }))
      toast.success('Section saved.')
      onSaved(saved)
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, ['title', 'subtitle', 'config'] as const)
      setErrors(split.fields)
      setFormError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {formError ? <ErrorBanner message={formError} /> : null}
      <TextField label="Title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
      <TextField label="Subtitle" value={subtitle} maxLength={300} onChange={(e) => setSubtitle(e.target.value)} error={errors.subtitle} />
      {limit ? (
        <TextField
          label="Items to show"
          inputMode="numeric"
          value={limitText}
          onChange={(e) => setLimitText(e.target.value)}
          error={errors.config}
          hint="A whole number from 1 to 24."
          className="max-w-40"
        />
      ) : null}
      <CheckboxField label="Visible on the home page" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save section
        </Button>
      </div>
    </form>
  )
}

export function SectionEditDialog({ section, onClose, onSaved }: { section: Section | null; onClose: () => void; onSaved: (s: Section) => void }) {
  return (
    <Overlay open={section !== null} onClose={onClose} title={section ? `Edit ${SECTION_LABELS[section.sectionKey]?.name ?? section.sectionKey}` : 'Edit section'} size="md">
      {section ? <SectionForm key={section.id} section={section} onClose={onClose} onSaved={onSaved} /> : null}
    </Overlay>
  )
}

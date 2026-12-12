import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../../../app/hooks'
import { fieldErrorMap } from '../../../api/errors'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { ImageField } from '../../../components/common/ImageField'
import { Button, Card, ErrorBanner, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { settingsApi } from '../api'
import {
  changedPayload,
  editableGroups,
  isEditable,
  optionLabel,
  READ_ONLY_SETTINGS,
  sameDraft,
  toDraft,
  validateSetting,
  type DraftValue,
} from '../logic'
import { cmsErrorMessage } from '../shared/cmsError'
import { ListSkeleton, LoadError } from '../shared/LoadState'
import { useApiQuery } from '../shared/useApiQuery'
import type { SettingItem, SettingsGroup } from '../types'

const GROUP_HINTS: Record<string, string> = {
  shipping: 'Shoppers get free shipping once the discounted cart reaches the threshold.',
  cod: 'Cash on delivery is the live payment method.',
  returns: 'How long after delivery a customer may ask for a return.',
  cancellation: 'The latest order status at which a customer can still cancel on their own.',
  tax: 'GST shown on invoices. When prices are inclusive, it is informational only.',
  brand: 'Name, tagline and images shown across the storefront.',
  announcement: 'The slim bar above the header.',
  contact: 'Shown in the footer and on the contact page.',
  social: 'Leave blank to hide an icon. Links must start with https://.',
  seo: 'Used when a page has no title or description of its own.',
  newsletter: 'Copy of the sign-up block on the home page and in the footer.',
}

function rangeHint(s: SettingItem): string | undefined {
  if (s.type === 'NUMBER' || s.type === 'INTEGER') {
    if (s.min !== undefined && s.max !== undefined) return `Between ${s.min} and ${s.max}${s.type === 'INTEGER' ? ', whole number' : ''}.`
    return s.type === 'INTEGER' ? 'Whole number.' : undefined
  }
  if (s.type === 'MEDIA_URL') return 'Choose an image from the media library.'
  if (s.type === 'LINK_URL') return 'A site path such as /shop, an https link, mailto: or tel:. Blank for none.'
  if (s.type === 'SOCIAL_URL') return 'Full https:// address.'
  if (s.maxLength !== undefined && (s.type === 'TEXT' || s.type === 'EMAIL')) return `Up to ${s.maxLength} characters.`
  return undefined
}

interface FieldProps {
  setting: SettingItem
  value: DraftValue
  error?: string
  onChange: (value: DraftValue) => void
}

function SettingField({ setting: s, value, error, onChange }: FieldProps) {
  const readOnlyReason = READ_ONLY_SETTINGS[s.key]
  const hint = readOnlyReason ?? rangeHint(s)
  switch (s.type) {
    case 'BOOLEAN':
      return <CheckboxField label={s.label} hint={hint} checked={value === true} disabled={!isEditable(s)} onChange={(e) => onChange(e.target.checked)} />
    case 'MEDIA_URL':
      return <ImageField label={s.label} value={String(value)} onChange={onChange} hint={hint} error={error} />
    case 'ENUM':
      return (
        <SelectField label={s.label} value={String(value)} error={error} hint={hint} onChange={(e) => onChange(e.target.value)}>
          {(s.options ?? []).map((o) => (
            <option key={o} value={o}>
              {optionLabel(o)}
            </option>
          ))}
        </SelectField>
      )
    case 'NUMBER':
    case 'INTEGER':
      return <TextField label={s.label} inputMode={s.type === 'INTEGER' ? 'numeric' : 'decimal'} value={String(value)} error={error} hint={hint} onChange={(e) => onChange(e.target.value)} />
    default: {
      const long = (s.maxLength ?? 0) >= 250 || s.key === 'contact.address'
      return long ? (
        <TextAreaField label={s.label} rows={3} value={String(value)} error={error} hint={hint} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <TextField
          label={s.label}
          type={s.type === 'EMAIL' ? 'email' : 'text'}
          value={String(value)}
          error={error}
          hint={hint}
          onChange={(e) => onChange(e.target.value)}
        />
      )
    }
  }
}

interface GroupCardProps {
  group: SettingsGroup
  edits: Record<string, DraftValue>
  errors: Record<string, string>
  saving: boolean
  formError?: string
  onEdit: (key: string, value: DraftValue) => void
  onSave: () => void
  onDiscard: () => void
}

function GroupCard({ group, edits, errors, saving, formError, onEdit, onSave, onDiscard }: GroupCardProps) {
  const editable = group.settings.some(isEditable)
  const dirty = group.settings.some((s) => isEditable(s) && s.key in edits && !sameDraft(edits[s.key], toDraft(s)))
  const headingId = `settings-${group.group}-heading`
  return (
    <Card className="p-5 sm:p-6">
      <section id={`settings-${group.group}`} aria-labelledby={headingId} className="scroll-mt-24">
        <h2 id={headingId} className="font-serif text-2xl text-charcoal">
          {group.label}
        </h2>
        {GROUP_HINTS[group.group] ? <p className="mt-1 text-sm text-muted">{GROUP_HINTS[group.group]}</p> : null}
        {formError ? (
          <div className="mt-4">
            <ErrorBanner message={formError} />
          </div>
        ) : null}
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {group.settings
            .filter((s) => s.type !== 'JSON')
            .map((s) => (
              <div key={s.key} className={s.type === 'MEDIA_URL' || (s.maxLength ?? 0) >= 250 || s.key === 'contact.address' ? 'sm:col-span-2' : undefined}>
                <SettingField setting={s} value={s.key in edits ? edits[s.key] : toDraft(s)} error={errors[s.key]} onChange={(v) => onEdit(s.key, v)} />
              </div>
            ))}
        </div>
        {editable ? (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-nude/50 pt-4">
            {dirty ? <span className="mr-auto text-xs text-muted">Unsaved changes</span> : null}
            <Button variant="secondary" onClick={onDiscard} disabled={!dirty || saving}>
              Discard changes
            </Button>
            <Button onClick={onSave} disabled={!dirty} loading={saving} aria-label={`Save ${group.label}`}>
              Save changes
            </Button>
          </div>
        ) : null}
      </section>
    </Card>
  )
}

export default function SettingsPage() {
  useDocumentTitle('Settings')
  const toast = useToast()
  const query = useApiQuery((signal) => settingsApi.get(signal), 'settings')
  const [edits, setEdits] = useState<Record<string, DraftValue>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [savingGroup, setSavingGroup] = useState<string | null>(null)

  const groups = query.data ? editableGroups(query.data.groups) : []

  function clearGroup(group: SettingsGroup) {
    const keys = new Set(group.settings.map((s) => s.key))
    setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.has(k))))
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.has(k))))
    setFormErrors((prev) => {
      const { [group.group]: _removed, ...rest } = prev
      return rest
    })
  }

  function edit(key: string, value: DraftValue) {
    setEdits((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const { [key]: _removed, ...rest } = prev
      return rest
    })
  }

  async function save(group: SettingsGroup) {
    const found: Record<string, string> = {}
    for (const s of group.settings) {
      if (!isEditable(s) || !(s.key in edits)) continue
      const message = validateSetting(s, edits[s.key])
      if (message) found[s.key] = message
    }
    if (Object.keys(found).length > 0) {
      setErrors((prev) => ({ ...prev, ...found }))
      return
    }
    const payload = changedPayload(group, edits)
    if (Object.keys(payload).length === 0) return
    setSavingGroup(group.group)
    setFormErrors((prev) => {
      const { [group.group]: _removed, ...rest } = prev
      return rest
    })
    try {
      const view = await settingsApi.update(payload)
      query.setData(view)
      clearGroup(group)
      toast.success(`${group.label} saved. The storefront shows the change now.`)
    } catch (e) {
      const map = fieldErrorMap(e)
      const own = Object.fromEntries(Object.entries(map).filter(([k]) => group.settings.some((s) => s.key === k)))
      if (Object.keys(own).length > 0) setErrors((prev) => ({ ...prev, ...own }))
      if (Object.keys(own).length === 0 || Object.keys(own).length < Object.keys(map).length) {
        setFormErrors((prev) => ({ ...prev, [group.group]: cmsErrorMessage(e) }))
      }
    } finally {
      setSavingGroup(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Business rules, brand and contact details. Every save is checked by the server and is live on the storefront straight away."
        actions={
          <Link to="/theme" className="text-sm text-charcoal underline underline-offset-4 hover:text-muted">
            Edit theme colours
          </Link>
        }
      />
      {query.error && !query.data ? <LoadError error={query.error} onRetry={query.reload} /> : null}
      {query.loading && !query.data ? <ListSkeleton rows={3} /> : null}
      {query.data ? (
        <>
          <nav aria-label="Settings sections" className="mb-6 flex flex-wrap gap-2">
            {groups.map((g) => (
              <a key={g.group} href={`#settings-${g.group}`} className="rounded-sm border border-nude bg-brand-white px-3 py-1.5 text-xs text-charcoal transition-colors hover:bg-beige">
                {g.label}
              </a>
            ))}
          </nav>
          <div className="space-y-6">
            {groups.map((g) => (
              <GroupCard
                key={g.group}
                group={g}
                edits={edits}
                errors={errors}
                saving={savingGroup === g.group}
                formError={formErrors[g.group]}
                onEdit={edit}
                onSave={() => void save(g)}
                onDiscard={() => clearGroup(g)}
              />
            ))}
          </div>
        </>
      ) : null}
    </>
  )
}

import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { CheckboxField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, Card, EmptyState, ErrorBanner, IconButton, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { ListSkeleton, LoadError } from '../../settings/shared/LoadState'
import { moveItem } from '../../settings/shared/order'
import { ReorderButtons } from '../../settings/shared/reorder'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { Switch } from '../../settings/shared/Switch'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { MENU_GROUPS, menusApi, requestFrom, validateMenuItem, type MenuErrors, type MenuForm, type MenuGroup, type MenuItem } from '../api'

function ItemForm({ menu, item, onClose, onSaved }: { menu: MenuGroup; item: MenuItem | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<MenuForm>({ label: item?.label ?? '', url: item?.url ?? '', active: item?.active ?? true, openInNewTab: item?.openInNewTab ?? false })
  const [errors, setErrors] = useState<MenuErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function set<K extends keyof MenuForm>(key: K, value: MenuForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    if (key === 'label' || key === 'url') setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const found = validateMenuItem(form)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    const input = { menu, label: form.label.trim(), url: form.url.trim(), sortOrder: null, active: form.active, openInNewTab: form.openInNewTab }
    try {
      if (item) await menusApi.update(item.id, input)
      else await menusApi.create(input)
      toast.success(item ? 'Menu item saved.' : 'Menu item added.')
      onSaved()
      onClose()
    } catch (e) {
      const split = splitServerErrors(e, ['label', 'url'] as const)
      setErrors(split.fields)
      setFormError(split.banner)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {formError ? <ErrorBanner message={formError} /> : null}
      <TextField label="Label" required value={form.label} maxLength={100} onChange={(e) => set('label', e.target.value)} error={errors.label} />
      <TextField
        label="Link"
        required
        value={form.url}
        onChange={(e) => set('url', e.target.value)}
        error={errors.url}
        placeholder="/shop"
        hint="A site path such as /shop, an https link, mailto: or tel:."
      />
      <CheckboxField label="Open in a new tab" checked={form.openInNewTab} onChange={(e) => set('openInNewTab', e.target.checked)} />
      <CheckboxField label="Active" hint="Inactive items are hidden from the storefront." checked={form.active} onChange={(e) => set('active', e.target.checked)} />
      <div className="flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {item ? 'Save item' : 'Add item'}
        </Button>
      </div>
    </form>
  )
}

export default function MenusPage() {
  useDocumentTitle('Menus')
  const toast = useToast()
  const [menu, setMenu] = useState<MenuGroup>('HEADER')
  const query = useApiQuery((signal) => menusApi.list(menu, signal), `menu-${menu}`)
  const [editing, setEditing] = useState<MenuItem | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<MenuItem | null>(null)
  const [busy, setBusy] = useState<number | 'order' | null>(null)
  const items = query.data ?? []
  const group = MENU_GROUPS.find((g) => g.value === menu)!

  async function move(index: number, delta: -1 | 1) {
    setBusy('order')
    try {
      query.setData(await menusApi.reorder(menu, moveItem(items, index, delta).map((m) => m.id)))
      toast.success('Order saved.')
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function toggle(m: MenuItem, patch: { active?: boolean; openInNewTab?: boolean }) {
    setBusy(m.id)
    try {
      const saved = await menusApi.update(m.id, requestFrom(m, patch))
      query.setData(items.map((x) => (x.id === m.id ? saved : x)))
      toast.success('Menu item saved.')
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    await menusApi.remove(deleting.id)
    toast.success('Menu item deleted.')
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader
        title="Menus"
        description="The links in the header and footer, in the order shoppers see them."
        actions={
          <Button icon="plus" onClick={() => setEditing(null)}>
            Add item
          </Button>
        }
      />
      <div role="tablist" aria-label="Menu" className="mb-4 flex flex-wrap gap-2">
        {MENU_GROUPS.map((g) => (
          <button
            key={g.value}
            type="button"
            role="tab"
            id={`menu-tab-${g.value}`}
            aria-selected={menu === g.value}
            aria-controls="menu-panel"
            onClick={() => setMenu(g.value)}
            className={`h-9 rounded-sm border px-4 text-sm transition-colors ${menu === g.value ? 'border-charcoal bg-charcoal text-brand-white' : 'border-nude bg-brand-white text-charcoal hover:bg-beige'}`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div id="menu-panel" role="tabpanel" aria-labelledby={`menu-tab-${menu}`}>
        <p className="mb-3 text-sm text-muted">{group.hint}</p>
        {query.error && !query.data ? <LoadError error={query.error} onRetry={query.reload} /> : null}
        {query.loading && !query.data ? <ListSkeleton rows={3} /> : null}
        {query.data && items.length === 0 ? (
          <Card>
            <EmptyState
              title="This menu is empty"
              message="Add the first link."
              action={
                <Button icon="plus" onClick={() => setEditing(null)}>
                  Add item
                </Button>
              }
            />
          </Card>
        ) : null}
        {items.length > 0 ? (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-nude/30" aria-label={`${group.label} links in display order`}>
              {items.map((m, i) => (
                <li key={m.id} className="flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium text-charcoal">{m.label}</p>
                    <p className="truncate text-sm text-muted">{m.url}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <StatusBadge status={m.active ? 'ACTIVE' : 'INACTIVE'} label={m.active ? 'Active' : 'Hidden'} />
                      {m.openInNewTab ? <span>Opens in a new tab</span> : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Switch checked={m.active} label={`Active: ${m.label}`} disabled={busy === m.id} onChange={(v) => void toggle(m, { active: v })} />
                    <ReorderButtons index={i} count={items.length} name={m.label} busy={busy === 'order'} onMove={(d) => void move(i, d)} />
                    <IconButton icon="edit" label={`Edit ${m.label}`} onClick={() => setEditing(m)} />
                    <IconButton icon="trash" label={`Delete ${m.label}`} className="text-danger" onClick={() => setDeleting(m)} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      <Overlay open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? 'Edit menu item' : 'Add menu item'} description={group.label} size="md">
        <ItemForm key={editing?.id ?? 'new'} menu={menu} item={editing ?? null} onClose={() => setEditing(undefined)} onSaved={query.reload} />
      </Overlay>
      <ConfirmDialog open={deleting !== null} title="Delete menu item?" confirmLabel="Delete item" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          <strong>{deleting?.label}</strong> will be removed from the {group.label.toLowerCase()} menu.
        </p>
      </ConfirmDialog>
    </>
  )
}

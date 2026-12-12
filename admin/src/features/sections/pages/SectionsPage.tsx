import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Card, EmptyState, IconButton, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { ListSkeleton, LoadError } from '../../settings/shared/LoadState'
import { moveItem } from '../../settings/shared/order'
import { ReorderButtons } from '../../settings/shared/reorder'
import { Switch } from '../../settings/shared/Switch'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { hasLimit, requestFrom, SECTION_LABELS, sectionsApi, type Section } from '../api'
import { SectionEditDialog } from '../components/SectionEditDialog'

function sectionName(s: Section): string {
  return SECTION_LABELS[s.sectionKey]?.name ?? s.sectionKey
}

export default function SectionsPage() {
  useDocumentTitle('Homepage sections')
  const toast = useToast()
  const query = useApiQuery((signal) => sectionsApi.list(signal), 'sections')
  const [editing, setEditing] = useState<Section | null>(null)
  const [busy, setBusy] = useState<number | 'order' | null>(null)

  const sections = query.data ? [...query.data].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id) : []

  async function move(index: number, delta: -1 | 1) {
    setBusy('order')
    try {
      query.setData(await sectionsApi.reorder(moveItem(sections, index, delta).map((s) => s.id)))
      toast.success('Order saved.')
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function toggleVisible(s: Section, visible: boolean) {
    setBusy(s.id)
    try {
      const saved = await sectionsApi.update(s.id, requestFrom(s, { visible }))
      query.setData(sections.map((x) => (x.id === s.id ? saved : x)))
      toast.success(visible ? `${sectionName(s)} is shown.` : `${sectionName(s)} is hidden.`)
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader title="Homepage sections" description="Choose which blocks the home page shows, their order and their headings. The seven blocks are fixed; you cannot add or remove one." />
      {query.error && !query.data ? <LoadError error={query.error} onRetry={query.reload} /> : null}
      {query.loading && !query.data ? <ListSkeleton rows={5} /> : null}
      {query.data && sections.length === 0 ? (
        <Card>
          <EmptyState title="No sections found" message="The home page sections are created with the database. Check the server migrations." />
        </Card>
      ) : null}
      {sections.length > 0 ? (
        <Card className="overflow-hidden">
          <ol className="divide-y divide-nude/30" aria-label="Home page sections in display order">
            {sections.map((s, i) => {
              const name = sectionName(s)
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-4 p-4">
                  <span className="w-6 shrink-0 text-center font-serif text-xl text-muted" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium text-charcoal">{s.title?.trim() || name}</p>
                    {s.subtitle ? <p className="truncate text-sm text-muted">{s.subtitle}</p> : null}
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{name}</span>
                      {hasLimit(s) ? <span>Shows {String(s.config?.limit)} items</span> : null}
                      <StatusBadge status={s.visible ? 'ACTIVE' : 'INACTIVE'} label={s.visible ? 'Visible' : 'Hidden'} />
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Switch checked={s.visible} label={`Visible: ${name}`} disabled={busy === s.id} onChange={(v) => void toggleVisible(s, v)} />
                    <ReorderButtons index={i} count={sections.length} name={name} busy={busy === 'order'} onMove={(d) => void move(i, d)} />
                    <IconButton icon="edit" label={`Edit ${name}`} onClick={() => setEditing(s)} />
                  </div>
                </li>
              )
            })}
          </ol>
        </Card>
      ) : null}
      <SectionEditDialog
        section={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved) => query.setData(sections.map((x) => (x.id === saved.id ? saved : x)))}
      />
    </>
  )
}

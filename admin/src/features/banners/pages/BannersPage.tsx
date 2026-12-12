import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, Card, EmptyState, IconButton, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { formatDateTime } from '../../../utils/format'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { ListSkeleton, LoadError } from '../../settings/shared/LoadState'
import { moveItem } from '../../settings/shared/order'
import { ReorderButtons } from '../../settings/shared/reorder'
import { Switch } from '../../settings/shared/Switch'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { bannersApi, PLACEMENTS, requestFrom, type Banner, type BannerPlacement } from '../api'
import { BannerFormDialog } from '../components/BannerFormDialog'
import { scheduleText } from '../logic'

function bannerName(b: Banner): string {
  return b.title?.trim() || `Banner ${b.id}`
}

function statusOf(b: Banner): { label: string; tone: 'success' | 'neutral' | 'warning' } {
  if (b.live) return { label: 'Live', tone: 'success' }
  if (!b.active) return { label: 'Inactive', tone: 'neutral' }
  const now = Date.now()
  if (b.startsAt && new Date(b.startsAt).getTime() > now) return { label: 'Scheduled', tone: 'warning' }
  return { label: 'Ended', tone: 'neutral' }
}

export default function BannersPage() {
  useDocumentTitle('Banners')
  const toast = useToast()
  const [placement, setPlacement] = useState<BannerPlacement>('HERO')
  const query = useApiQuery((signal) => bannersApi.list(placement, signal), `banners-${placement}`)
  const [editing, setEditing] = useState<Banner | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Banner | null>(null)
  const [busyId, setBusyId] = useState<number | 'order' | null>(null)

  const banners = query.data ?? []
  const info = PLACEMENTS.find((p) => p.value === placement)!

  async function move(index: number, delta: -1 | 1) {
    const ids = moveItem(banners, index, delta).map((b) => b.id)
    setBusyId('order')
    try {
      query.setData(await bannersApi.reorder(placement, ids))
      toast.success('Order saved.')
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  async function toggleActive(b: Banner, active: boolean) {
    setBusyId(b.id)
    try {
      const saved = await bannersApi.update(b.id, requestFrom(b, { active }))
      query.setData(banners.map((x) => (x.id === b.id ? saved : x)))
      toast.success(active ? `${bannerName(b)} is active.` : `${bannerName(b)} is hidden.`)
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    await bannersApi.remove(deleting.id)
    toast.success('Banner deleted.')
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader
        title="Banners"
        description="The large images on the home page. Each save is live on the storefront straight away."
        actions={
          <Button icon="plus" onClick={() => setEditing(null)}>
            Add banner
          </Button>
        }
      />
      <div role="tablist" aria-label="Banner placement" className="mb-4 flex flex-wrap gap-2">
        {PLACEMENTS.map((p) => (
          <button
            key={p.value}
            type="button"
            role="tab"
            id={`banner-tab-${p.value}`}
            aria-selected={placement === p.value}
            aria-controls="banner-panel"
            onClick={() => setPlacement(p.value)}
            className={`h-9 rounded-sm border px-4 text-sm transition-colors ${placement === p.value ? 'border-charcoal bg-charcoal text-brand-white' : 'border-nude bg-brand-white text-charcoal hover:bg-beige'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div id="banner-panel" role="tabpanel" aria-labelledby={`banner-tab-${placement}`}>
        <p className="mb-3 text-sm text-muted">{info.hint}</p>
        {query.error && !query.data ? <LoadError error={query.error} onRetry={query.reload} /> : null}
        {query.loading && !query.data ? <ListSkeleton /> : null}
        {query.data && banners.length === 0 ? (
          <Card>
            <EmptyState
              title={`No ${info.label.toLowerCase()} banners yet`}
              message="Add a banner with an image, a title and buttons."
              action={
                <Button icon="plus" onClick={() => setEditing(null)}>
                  Add banner
                </Button>
              }
            />
          </Card>
        ) : null}
        {banners.length > 0 ? (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-nude/30" aria-label={`${info.label} banners in display order`}>
              {banners.map((b, i) => {
                const status = statusOf(b)
                const name = bannerName(b)
                return (
                  <li key={b.id} className="flex flex-wrap items-center gap-4 p-4">
                    <img src={b.imageUrl} alt="" width={112} height={64} loading="lazy" className="h-16 w-28 shrink-0 rounded-sm border border-nude/50 bg-beige object-cover" />
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="truncate font-medium text-charcoal">{name}</p>
                      {b.subtitle ? <p className="truncate text-sm text-muted">{b.subtitle}</p> : null}
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <StatusBadge status={status.label} tone={status.tone} />
                        <span>{scheduleText(b, formatDateTime)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Switch checked={b.active} label={`Active: ${name}`} disabled={busyId === b.id} onChange={(v) => void toggleActive(b, v)} />
                      <ReorderButtons index={i} count={banners.length} name={name} busy={busyId === 'order'} onMove={(d) => void move(i, d)} />
                      <IconButton icon="edit" label={`Edit ${name}`} onClick={() => setEditing(b)} />
                      <IconButton icon="trash" label={`Delete ${name}`} className="text-danger" onClick={() => setDeleting(b)} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        ) : null}
      </div>

      <BannerFormDialog open={editing !== undefined} banner={editing ?? null} placement={placement} onClose={() => setEditing(undefined)} onSaved={() => query.reload()} />
      <ConfirmDialog open={deleting !== null} title="Delete banner?" confirmLabel="Delete banner" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          <strong>{deleting ? bannerName(deleting) : ''}</strong> will be removed from the storefront for good.
        </p>
        <p className="text-muted">To hide it for a while instead, switch it off.</p>
      </ConfirmDialog>
    </>
  )
}

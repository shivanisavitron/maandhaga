import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { Button, Card, EmptyState, IconButton, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { ListSkeleton, LoadError } from '../../settings/shared/LoadState'
import { moveItem } from '../../settings/shared/order'
import { ReorderButtons } from '../../settings/shared/reorder'
import { Switch } from '../../settings/shared/Switch'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { requestFrom, testimonialsApi, type Testimonial } from '../api'
import { TestimonialFormDialog } from '../components/TestimonialFormDialog'

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="text-sm tracking-widest text-charcoal">
      {'★'.repeat(rating)}
      <span className="text-nude">{'★'.repeat(5 - rating)}</span>
    </span>
  )
}

export default function TestimonialsPage() {
  useDocumentTitle('Testimonials')
  const toast = useToast()
  const query = useApiQuery((signal) => testimonialsApi.list(signal), 'testimonials')
  const [editing, setEditing] = useState<Testimonial | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Testimonial | null>(null)
  const [busy, setBusy] = useState<number | 'order' | null>(null)
  const items = query.data ?? []

  async function move(index: number, delta: -1 | 1) {
    setBusy('order')
    try {
      query.setData(await testimonialsApi.reorder(moveItem(items, index, delta).map((t) => t.id)))
      toast.success('Order saved.')
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function toggleActive(t: Testimonial, active: boolean) {
    setBusy(t.id)
    try {
      const saved = await testimonialsApi.update(t.id, requestFrom(t, { active }))
      query.setData(items.map((x) => (x.id === t.id ? saved : x)))
      toast.success(active ? `${t.customerName}'s testimonial is active.` : `${t.customerName}'s testimonial is hidden.`)
    } catch (e) {
      toast.error(cmsErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    await testimonialsApi.remove(deleting.id)
    toast.success('Testimonial deleted.')
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader
        title="Testimonials"
        description="Customer quotes shown on the home page, in this order."
        actions={
          <Button icon="plus" onClick={() => setEditing(null)}>
            Add testimonial
          </Button>
        }
      />
      {query.error && !query.data ? <LoadError error={query.error} onRetry={query.reload} /> : null}
      {query.loading && !query.data ? <ListSkeleton /> : null}
      {query.data && items.length === 0 ? (
        <Card>
          <EmptyState
            title="No testimonials yet"
            message="Add a quote from a happy customer."
            action={
              <Button icon="plus" onClick={() => setEditing(null)}>
                Add testimonial
              </Button>
            }
          />
        </Card>
      ) : null}
      {items.length > 0 ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-nude/30" aria-label="Testimonials in display order">
            {items.map((t, i) => (
              <li key={t.id} className="flex flex-wrap items-center gap-4 p-4">
                {t.avatarUrl ? (
                  <img src={t.avatarUrl} alt="" width={48} height={48} loading="lazy" className="size-12 shrink-0 rounded-full border border-nude/50 bg-beige object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-beige font-serif text-xl text-charcoal">
                    {t.customerName.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium text-charcoal">
                    {t.customerName}
                    {t.location ? <span className="font-normal text-muted">, {t.location}</span> : null}
                  </p>
                  <p className="line-clamp-2 text-sm text-muted">{t.quote}</p>
                  <div className="mt-1">
                    <Stars rating={t.rating} />
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Switch checked={t.active} label={`Active: ${t.customerName}`} disabled={busy === t.id} onChange={(v) => void toggleActive(t, v)} />
                  <ReorderButtons index={i} count={items.length} name={t.customerName} busy={busy === 'order'} onMove={(d) => void move(i, d)} />
                  <IconButton icon="edit" label={`Edit ${t.customerName}`} onClick={() => setEditing(t)} />
                  <IconButton icon="trash" label={`Delete ${t.customerName}`} className="text-danger" onClick={() => setDeleting(t)} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <TestimonialFormDialog item={editing} onClose={() => setEditing(undefined)} onSaved={query.reload} />
      <ConfirmDialog open={deleting !== null} title="Delete testimonial?" confirmLabel="Delete testimonial" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          The testimonial from <strong>{deleting?.customerName}</strong> will be removed for good.
        </p>
      </ConfirmDialog>
    </>
  )
}

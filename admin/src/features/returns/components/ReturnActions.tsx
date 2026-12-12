import { useState, type FormEvent, type ReactNode } from 'react'
import { useToast } from '../../../app/hooks'
import { CheckboxField, TextAreaField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, Card, ErrorBanner, Notice } from '../../../components/common/ui'
import { returnsApi } from '../api'
import { describeReturnError, plannedActions, returnActionRequest, validateReturnAction, type ReturnActionMeta } from '../logic'
import type { AdminReturn } from '../types'

interface Props {
  detail: AdminReturn
  /** The server's answer to an action: it replaces what is on screen. */
  onUpdated: (next: AdminReturn) => void
  /** The request changed elsewhere (or the move is no longer legal): reload it. */
  onStale: () => void
  /** Rendered below the workflow buttons (the "Create refund" control belongs to the refunds feature). */
  children?: ReactNode
}

const SUCCESS: Record<ReturnActionMeta['action'], string> = {
  APPROVE: 'Request approved.',
  REJECT: 'Request rejected. The customer has been told why.',
  MARK_PICKED_UP: 'Marked as picked up.',
  MARK_RECEIVED: 'Marked as received.',
  CLOSE: 'Request closed.',
}

function ActionDialog({ detail, meta, onClose, onUpdated, onStale }: Omit<Props, 'children'> & { meta: ReturnActionMeta | null; onClose: () => void }) {
  const toast = useToast()
  const [note, setNote] = useState('')
  const [restock, setRestock] = useState(false)
  const [noteError, setNoteError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function close() {
    if (busy) return
    setNote('')
    setRestock(false)
    setNoteError(undefined)
    setFormError(null)
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!meta) return
    setFormError(null)
    const draft = { note, restock }
    const found = validateReturnAction(meta.action, draft)
    setNoteError(found)
    if (found) return
    setBusy(true)
    try {
      const next = await returnsApi.act(detail.id, returnActionRequest(meta.action, draft))
      toast.success(SUCCESS[meta.action])
      setNote('')
      setRestock(false)
      onClose()
      onUpdated(next)
    } catch (err) {
      const described = describeReturnError(err)
      if (described.stale) onStale()
      if (described.noteField) setNoteError(described.message)
      else setFormError(described.message)
    } finally {
      setBusy(false)
    }
  }

  const receiving = meta?.action === 'MARK_RECEIVED'
  return (
    <Overlay
      open={meta !== null}
      onClose={close}
      title={meta?.title ?? ''}
      description={meta ? `Request #${detail.id} for order ${detail.orderNumber}. ${meta.effect}` : undefined}
      size="md"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="return-action-form" variant={meta?.variant === 'danger' ? 'danger' : 'primary'} loading={busy}>
            {meta?.confirmLabel}
          </Button>
        </>
      }
    >
      <form id="return-action-form" onSubmit={submit} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        {receiving ? (
          <div className="space-y-2 rounded-sm bg-beige/50 p-3">
            <p className="text-sm text-charcoal">
              {detail.quantity} {detail.quantity === 1 ? 'unit' : 'units'} of <strong>{detail.productName}</strong>
              {detail.size ? `, size ${detail.size}` : ''}
              {detail.color ? `, ${detail.color}` : ''}
            </p>
            <CheckboxField
              label="Put the returned units back in stock"
              hint="Leave this off for damaged or unsellable goods. Stock is added back once and cannot be changed later."
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
          </div>
        ) : null}
        <TextAreaField
          label={meta?.noteRequired ? 'Note for the customer' : 'Note for the customer (optional)'}
          required={meta?.noteRequired}
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setNoteError(undefined)
          }}
          error={noteError}
          hint={meta?.noteRequired ? 'Explain why. It is shown to the customer and e-mailed to them.' : 'Shown to the customer and e-mailed to them.'}
        />
      </form>
    </Overlay>
  )
}

export function ReturnActions({ detail, onUpdated, onStale, children }: Props) {
  const actions = plannedActions(detail.allowedActions)
  const [active, setActive] = useState<ReturnActionMeta | null>(null)
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-serif text-2xl text-charcoal">Actions</h2>
      {actions.length === 0 ? (
        <Notice>{detail.status === 'REJECTED' ? 'This request was rejected. No further changes are possible.' : 'This request is closed. No further changes are possible.'}</Notice>
      ) : (
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => (
            <Button key={a.action} variant={a.variant} onClick={() => setActive(a)}>
              {a.label}
            </Button>
          ))}
        </div>
      )}
      {children}
      <ActionDialog detail={detail} meta={active} onClose={() => setActive(null)} onUpdated={onUpdated} onStale={onStale} />
    </Card>
  )
}

import { useState, type FormEvent } from 'react'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { statusLabel } from '../../../components/common/StatusBadge'
import { Button, Card, ErrorBanner, Notice } from '../../../components/common/ui'
import { ordersApi } from '../api'
import { describeOrderError, planActions, shipmentRequest, validateShipment, type ShipmentDraft, type ShipmentErrors } from '../logic'
import type { AdminOrder, OrderStatus } from '../types'

interface Props {
  detail: AdminOrder
  onUpdated: (next: AdminOrder) => void
  /** The order changed elsewhere (or the move is no longer legal): reload it. */
  onStale: () => void
}

/** Runs an action, reports an error through `describeOrderError` and reloads the order when it went stale. */
function useOrderAction(onStale: () => void) {
  return async function run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action()
    } catch (e) {
      const described = describeOrderError(e)
      if (described.stale) onStale()
      throw new Error(described.message)
    }
  }
}

function StatusForm({ detail, options, onUpdated, onStale }: Props & { options: OrderStatus[] }) {
  const toast = useToast()
  const run = useOrderAction(onStale)
  const [choice, setChoice] = useState<OrderStatus | ''>('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The options change after every update; a choice that is no longer legal is simply not selected.
  const selected = options.includes(choice as OrderStatus) ? (choice as OrderStatus) : ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!selected) {
      setError('Choose the next status first.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      const next = await run(() => ordersApi.setStatus(detail.order.id, selected, note))
      toast.success(`Order marked ${statusLabel(selected).toLowerCase()}.`)
      setChoice('')
      setNote('')
      onUpdated(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the status.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3" aria-label="Update status">
      {error ? <ErrorBanner message={error} /> : null}
      <SelectField label="Next status" value={selected} onChange={(e) => setChoice(e.target.value as OrderStatus | '')}>
        <option value="">Choose a status…</option>
        {options.map((s) => (
          <option key={s} value={s}>
            {statusLabel(s)}
          </option>
        ))}
      </SelectField>
      <TextAreaField label="Note for the customer (optional)" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} hint="Shown on their order tracking and e-mailed to them." />
      <Button type="submit" loading={busy} className="w-full">
        Update status
      </Button>
    </form>
  )
}

function ShipmentDialog({ detail, open, onClose, onUpdated, onStale }: Props & { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const run = useOrderAction(onStale)
  const [draft, setDraft] = useState<ShipmentDraft>({ courier: '', trackingNumber: '', trackingUrl: '' })
  const [errors, setErrors] = useState<ShipmentErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function set<K extends keyof ShipmentDraft>(key: K, value: string) {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  function close() {
    if (busy) return
    setFormError(null)
    setErrors({})
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    const found = validateShipment(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    try {
      const next = await run(() => ordersApi.addShipment(detail.order.id, shipmentRequest(draft)))
      toast.success('Shipment added. The order is now shipped.')
      setDraft({ courier: '', trackingNumber: '', trackingUrl: '' })
      onClose()
      onUpdated(next)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add the shipment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay
      open={open}
      onClose={close}
      title="Add shipment"
      description={`Order ${detail.order.orderNumber}. Saving moves the order to Shipped and e-mails the customer.`}
      size="md"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="shipment-form" loading={busy}>
            Save shipment
          </Button>
        </>
      }
    >
      <form id="shipment-form" onSubmit={submit} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        <TextField label="Courier" required maxLength={100} autoComplete="off" value={draft.courier} onChange={(e) => set('courier', e.target.value)} error={errors.courier} placeholder="e.g. Delhivery" />
        <TextField label="Tracking number" maxLength={100} autoComplete="off" value={draft.trackingNumber} onChange={(e) => set('trackingNumber', e.target.value)} error={errors.trackingNumber} />
        <TextField
          label="Tracking link"
          type="url"
          inputMode="url"
          maxLength={500}
          autoComplete="off"
          value={draft.trackingUrl}
          onChange={(e) => set('trackingUrl', e.target.value)}
          error={errors.trackingUrl}
          hint="Optional. The customer gets this link in the shipping e-mail."
          placeholder="https://"
        />
      </form>
    </Overlay>
  )
}

function CancelDialog({ detail, open, onClose, onUpdated, onStale }: Props & { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const run = useOrderAction(onStale)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function close() {
    if (busy) return
    setFormError(null)
    setError(undefined)
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    const text = reason.trim()
    if (!text) {
      setError('A reason is required. The customer sees it.')
      return
    }
    if (text.length > 500) {
      setError('The reason must be at most 500 characters.')
      return
    }
    setBusy(true)
    try {
      const next = await run(() => ordersApi.cancel(detail.order.id, text))
      toast.success('Order cancelled. Stock was returned to the shelf.')
      setReason('')
      onClose()
      onUpdated(next)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not cancel the order.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay
      open={open}
      onClose={close}
      title="Cancel order"
      description={`Order ${detail.order.orderNumber} will be cancelled, stock returned and the customer e-mailed. This cannot be undone.`}
      size="md"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Keep order
          </Button>
          <Button type="submit" form="cancel-form" variant="danger" loading={busy}>
            Cancel order
          </Button>
        </>
      }
    >
      <form id="cancel-form" onSubmit={submit} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        <TextAreaField
          label="Reason"
          required
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setError(undefined)
          }}
          error={error}
          hint="Shown to the customer and stored in the order history."
        />
      </form>
    </Overlay>
  )
}

export function OrderActions({ detail, onUpdated, onStale }: Props) {
  const toast = useToast()
  const run = useOrderAction(onStale)
  const plan = planActions(detail)
  const [shipOpen, setShipOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [codOpen, setCodOpen] = useState(false)

  return (
    <Card className="space-y-5 p-5">
      <h2 className="font-serif text-2xl text-charcoal">Actions</h2>
      {!plan.any ? <Notice>No further changes are available for this order. Returns and refunds are handled in their own sections.</Notice> : null}

      {plan.canConfirmCod ? (
        <div className="space-y-1.5">
          <Button className="w-full" onClick={() => setCodOpen(true)}>
            Confirm COD order
          </Button>
          <p className="text-xs text-muted">Confirms the cash on delivery order and e-mails the customer.</p>
        </div>
      ) : null}

      {plan.statusOptions.length > 0 ? <StatusForm detail={detail} options={plan.statusOptions} onUpdated={onUpdated} onStale={onStale} /> : null}

      {plan.canShip || plan.canCancel ? (
        <div className="flex flex-wrap gap-2 border-t border-nude/50 pt-4">
          {plan.canShip ? (
            <Button variant="secondary" onClick={() => setShipOpen(true)}>
              Add shipment
            </Button>
          ) : null}
          {plan.canCancel ? (
            <Button variant="danger" onClick={() => setCancelOpen(true)}>
              Cancel order
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={codOpen}
        title="Confirm cash on delivery order"
        confirmLabel="Confirm order"
        onClose={() => setCodOpen(false)}
        onConfirm={async () => {
          const next = await run(() => ordersApi.confirmCod(detail.order.id))
          toast.success('Order confirmed.')
          setCodOpen(false)
          onUpdated(next)
        }}
      >
        <p>
          Order <strong>{detail.order.orderNumber}</strong> moves from Placed to Confirmed and the customer is e-mailed.
        </p>
      </ConfirmDialog>
      <ShipmentDialog detail={detail} open={shipOpen} onClose={() => setShipOpen(false)} onUpdated={onUpdated} onStale={onStale} />
      <CancelDialog detail={detail} open={cancelOpen} onClose={() => setCancelOpen(false)} onUpdated={onUpdated} onStale={onStale} />
    </Card>
  )
}

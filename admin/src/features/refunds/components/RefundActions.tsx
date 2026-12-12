import { useState, type FormEvent } from 'react'
import { useToast } from '../../../app/hooks'
import { TextAreaField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, Card, ErrorBanner, Notice } from '../../../components/common/ui'
import { formatMoney } from '../../../utils/format'
import { refundsApi } from '../api'
import {
  acceptsProviderRefundId,
  COD_REFUND_EXPLANATION,
  describeRefundError,
  ONLINE_REFUND_EXPLANATION,
  refundActions,
  refundUpdateRequest,
  validateRefundStatusChange,
  type RefundActionMeta,
  type RefundStatusErrors,
} from '../logic'
import type { Refund } from '../types'

interface Props {
  refund: Refund
  onUpdated: (next: Refund) => void
  /** The refund changed elsewhere (or the move is no longer legal): reload it. */
  onStale: () => void
}

const SUCCESS = {
  APPROVED: 'Refund approved.',
  PROCESSING: 'Refund marked as processing.',
  REFUNDED: 'Refund recorded as paid. The customer has been e-mailed.',
  FAILED: 'Refund marked as failed.',
  REQUESTED: 'Refund updated.',
} as const

function StatusDialog({ refund, meta, onClose, onUpdated, onStale }: Props & { meta: RefundActionMeta | null; onClose: () => void }) {
  const toast = useToast()
  const [note, setNote] = useState('')
  const [providerRefundId, setProviderRefundId] = useState('')
  const [errors, setErrors] = useState<RefundStatusErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function reset() {
    setNote('')
    setProviderRefundId('')
    setErrors({})
    setFormError(null)
  }

  function close() {
    if (busy) return
    reset()
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!meta) return
    setFormError(null)
    const draft = { note, providerRefundId }
    const found = validateRefundStatusChange(refund, meta.status, draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    try {
      const next = await refundsApi.update(refund.id, refundUpdateRequest(refund, meta.status, draft))
      toast.success(SUCCESS[meta.status])
      reset()
      onClose()
      onUpdated(next)
    } catch (err) {
      const described = describeRefundError(err)
      if (described.stale) onStale()
      if (described.field === 'note' || described.field === 'providerRefundId') setErrors({ [described.field]: described.message })
      else setFormError(described.message)
    } finally {
      setBusy(false)
    }
  }

  const showProviderId = meta ? acceptsProviderRefundId(refund, meta.status) : false
  return (
    <Overlay
      open={meta !== null}
      onClose={close}
      title={meta?.title ?? ''}
      description={meta ? `Refund #${refund.id} of ${formatMoney(refund.amount)} for order ${refund.orderNumber}. ${meta.effect}` : undefined}
      size="md"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="refund-status-form" variant={meta?.variant === 'danger' ? 'danger' : 'primary'} loading={busy}>
            {meta?.label}
          </Button>
        </>
      }
    >
      <form id="refund-status-form" onSubmit={submit} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        {meta?.status === 'REFUNDED' && refund.offline ? <Notice>{COD_REFUND_EXPLANATION}</Notice> : null}
        {showProviderId ? (
          <TextField
            label="Provider refund id (optional)"
            maxLength={100}
            autoComplete="off"
            value={providerRefundId}
            onChange={(e) => {
              setProviderRefundId(e.target.value)
              setErrors((prev) => ({ ...prev, providerRefundId: undefined }))
            }}
            error={errors.providerRefundId}
            hint="The refund id from your payment provider. Each id can be recorded once."
          />
        ) : null}
        <TextAreaField
          label={meta?.noteRequired ? 'Note' : 'Note (optional)'}
          required={meta?.noteRequired}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setErrors((prev) => ({ ...prev, note: undefined }))
          }}
          error={errors.note}
          hint={meta?.noteRequired ? 'Say what went wrong. It is added to the refund reason.' : 'Added to the refund reason, for your records.'}
        />
      </form>
    </Overlay>
  )
}

export function RefundActions({ refund, onUpdated, onStale }: Props) {
  const actions = refundActions(refund.allowedStatuses)
  const [active, setActive] = useState<RefundActionMeta | null>(null)
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-serif text-2xl text-charcoal">Actions</h2>
      <Notice tone="warning">{refund.offline ? COD_REFUND_EXPLANATION : ONLINE_REFUND_EXPLANATION}</Notice>
      {actions.length === 0 ? (
        <p className="text-sm text-muted">{refund.status === 'REFUNDED' ? 'This refund is complete.' : 'This refund failed. Open a new refund from the return or order if the customer is still owed money.'}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => (
            <Button key={a.status} variant={a.variant} onClick={() => setActive(a)}>
              {a.label}
            </Button>
          ))}
        </div>
      )}
      <StatusDialog refund={refund} meta={active} onClose={() => setActive(null)} onUpdated={onUpdated} onStale={onStale} />
    </Card>
  )
}

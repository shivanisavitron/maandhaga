import { useState } from 'react'
import { ApiError } from '../../../api/client'
import { errorMessage } from '../../../api/errors'
import { ErrorBanner } from '../../../components/common/feedback'
import { Modal } from '../../account/components/Modal'
import { ordersApi } from '../api'
import type { OrderDetail } from '../types'

const MAX_REASON = 500

interface CancelOrderDialogProps {
  orderNumber: string
  open: boolean
  onClose: () => void
  /** The updated order the server returned (status CANCELLED). */
  onCancelled: (order: OrderDetail) => void
  /** The server says the order can no longer be cancelled: the parent re-reads it. */
  onNotAllowed: () => void
}

/** Confirmation dialog for `POST /orders/{orderNumber}/cancel` with an optional reason; server errors are shown inside. */
export function CancelOrderDialog({ orderNumber, open, onClose, onCancelled, onNotAllowed }: CancelOrderDialogProps) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tooLong = reason.length > MAX_REASON

  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }

  const confirm = async () => {
    if (tooLong) return
    setBusy(true)
    setError(null)
    try {
      const order = await ordersApi.cancel(orderNumber, reason.trim() || undefined)
      setReason('')
      onCancelled(order)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CANCELLATION_NOT_ALLOWED') {
        setError(`${e.message || 'This order can no longer be cancelled.'} It may already be on its way.`)
        onNotAllowed()
      } else if (e instanceof ApiError && e.code === 'ORDER_NOT_FOUND') {
        setError('We could not find this order any more.')
        onNotAllowed()
      } else {
        setError(errorMessage(e, 'We could not cancel your order. Please try again.'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={close} title="Cancel this order?" busy={busy}>
      <div className="space-y-5">
        <p className="text-sm text-muted">
          Order {orderNumber} will be cancelled and the items go back on the shelf. This cannot be undone.
        </p>
        <div>
          <label htmlFor="cancel-reason" className="field-label">
            Reason (optional)
          </label>
          <textarea
            id="cancel-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="field-input py-2"
            aria-invalid={tooLong ? 'true' : undefined}
            aria-describedby={tooLong ? 'cancel-reason-error' : undefined}
            placeholder="Tell us why, if you like"
          />
          {tooLong ? (
            <p id="cancel-reason-error" className="field-error">
              Please keep the reason under {MAX_REASON} characters ({reason.length} entered).
            </p>
          ) : null}
        </div>
        {error ? <ErrorBanner message={error} /> : null}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" disabled={busy || tooLong} onClick={() => void confirm()}>
            {busy ? 'Cancelling...' : 'Yes, cancel order'}
          </button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>
            Keep my order
          </button>
        </div>
      </div>
    </Modal>
  )
}

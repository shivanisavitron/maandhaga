import { useState, type ReactNode } from 'react'
import { errorMessage } from '../../api/errors'
import { Overlay } from './Overlay'
import { Button } from './ui'

interface ConfirmDialogProps {
  open: boolean
  title: string
  /** Explain the consequence in plain words. */
  children: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  /** Awaited; when it throws the message is shown inside the dialog and the dialog stays open. */
  onConfirm: () => Promise<void> | void
  onClose: () => void
}

export function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger, onConfirm, onClose }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
      return
    }
    setBusy(false)
  }

  function close() {
    if (busy) return
    setError(null)
    onClose()
  }

  return (
    <Overlay
      open={open}
      onClose={close}
      title={title}
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={run} loading={busy} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-charcoal">{children}</div>
      {error ? (
        <p role="alert" className="mt-4 rounded-sm border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </Overlay>
  )
}

import { useState } from 'react'
import { errorCode, errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { TextAreaField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import type { InventoryRow } from '../../../types/catalog'
import { inventoryApi } from '../api'
import { validateAdjustment, type AdjustErrors } from '../validation'

function AdjustForm({ row, onClose, onSaved }: { row: InventoryRow; onClose: () => void; onSaved: (row: InventoryRow) => void }) {
  const toast = useToast()
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<AdjustErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const parsed = /^[+-]?\d+$/.test(delta.trim()) ? Number(delta.trim()) : null
  const preview = parsed !== null && parsed !== 0 ? row.onHand + parsed : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    const found = validateAdjustment(delta, reason, row)
    setErrors(found)
    if (found.delta || found.reason) return
    setBusy(true)
    try {
      const updated = await inventoryApi.adjust(row.variantId, Number(delta.trim()), reason.trim())
      toast.success(`Stock updated: ${updated.onHand} on hand.`)
      onSaved(updated)
      onClose()
    } catch (err) {
      const code = errorCode(err)
      if (code === 'INVALID_DELTA') setErrors({ delta: errorMessage(err) })
      else if (code === 'INSUFFICIENT_STOCK') setErrors({ delta: errorMessage(err) })
      else setFormError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <>
      <form id="adjust-form" onSubmit={submit} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        <dl className="grid grid-cols-3 gap-3 rounded-sm bg-beige/50 p-3 text-center text-sm">
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">On hand</dt>
            <dd className="text-lg text-charcoal">{row.onHand}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Reserved</dt>
            <dd className="text-lg text-charcoal">{row.reserved}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Available</dt>
            <dd className="text-lg text-charcoal">{row.available}</dd>
          </div>
        </dl>
        <TextField
          label="Change"
          required
          inputMode="numeric"
          autoComplete="off"
          value={delta}
          onChange={(e) => {
            setDelta(e.target.value)
            setErrors((prev) => ({ ...prev, delta: undefined }))
          }}
          hint={preview !== null ? `New on-hand stock: ${preview}` : 'Positive adds stock, negative removes it.'}
          error={errors.delta}
        />
        <TextAreaField label="Reason" required rows={3} value={reason} onChange={(e) => {
            setReason(e.target.value)
            setErrors((prev) => ({ ...prev, reason: undefined }))
          }} error={errors.reason} hint="Recorded in the stock history." />
      </form>
      <div className="mt-6 flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" form="adjust-form" loading={busy}>
          Update stock
        </Button>
      </div>
    </>
  )
}

interface Props {
  row: InventoryRow | null
  onClose: () => void
  onSaved: (row: InventoryRow) => void
}

export function AdjustStockDialog({ row, onClose, onSaved }: Props) {
  return (
    <Overlay
      open={row !== null}
      onClose={onClose}
      title="Adjust stock"
      description={row ? `${row.productName} · ${row.sizeLabel} / ${row.colorName} · ${row.sku}` : undefined}
      size="sm"
    >
      {row ? <AdjustForm key={row.variantId} row={row} onClose={onClose} onSaved={onSaved} /> : null}
    </Overlay>
  )
}

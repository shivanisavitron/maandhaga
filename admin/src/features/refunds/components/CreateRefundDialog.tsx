import { useState, type FormEvent } from 'react'
import { useToast } from '../../../app/hooks'
import { SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner, Notice } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import { formatMoney } from '../../../utils/format'
import type { AdminReturn } from '../../returns/types'
import { refundsApi } from '../api'
import { COD_REFUND_EXPLANATION, describeRefundError, parseRefundAmount, refundableBalance, refundCreateRequest, validateRefundReason } from '../logic'
import type { Refund } from '../types'
import { targetOrderId, targetOrderNumber, targetUpperBound, type RefundTarget } from '../targets'
import { RefundTargetPicker } from './RefundTargetPicker'

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (refund: Refund) => void
  /** Open the dialog for one return (from the return screen): no picker, the target is fixed. */
  fixedReturn?: AdminReturn
  /** The return/order on screen is probably out of date (someone else changed it): reload it. */
  onStale?: () => void
}

interface Errors {
  target?: string
  amount?: string
  reason?: string
}

export function CreateRefundDialog({ open, onClose, onCreated, fixedReturn, onStale }: Props) {
  const toast = useToast()
  const [kind, setKind] = useState<RefundTarget['kind']>('return')
  const [picked, setPicked] = useState<RefundTarget | null>(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const target: RefundTarget | null = fixedReturn ? { kind: 'return', ret: fixedReturn } : picked && picked.kind === kind ? picked : null
  const orderId = target ? targetOrderId(target) : 0
  const orderNumber = target ? targetOrderNumber(target) : ''
  // The server's balance is read from the order's existing refunds; without any, the most that was paid is the bound.
  const balance = useQuery((signal) => refundsApi.list({ q: orderNumber, page: 0, size: 100 }, signal), `${open}:${orderNumber}`, open && target !== null)
  const cap = target ? (balance.data ? refundableBalance(balance.data.items, orderId, targetUpperBound(target)) : targetUpperBound(target)) : undefined
  const codTarget = target?.kind === 'return' && target.ret.paymentMethod === 'COD'

  function reset() {
    setKind('return')
    setPicked(null)
    setAmount('')
    setReason('')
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
    setFormError(null)
    const found: Errors = {}
    if (!target) found.target = kind === 'return' ? 'Choose the return to refund.' : 'Choose the cancelled order to refund.'
    const parsed = parseRefundAmount(amount, cap)
    if (parsed.error) found.amount = parsed.error
    else if (target && cap !== undefined && cap <= 0) found.amount = 'Nothing is left to refund on this payment.'
    const reasonError = validateRefundReason(reason)
    if (reasonError) found.reason = reasonError
    setErrors(found)
    if (!target || Object.keys(found).length > 0) return
    setBusy(true)
    try {
      const idPart = target.kind === 'return' ? { returnId: target.ret.id } : { orderId: target.order.id }
      const created = await refundsApi.create(refundCreateRequest(idPart, parsed.value, reason))
      toast.success('Refund opened. Approve it when you are ready to pay it out.')
      reset()
      onCreated(created)
    } catch (err) {
      const described = describeRefundError(err)
      if (described.stale || described.field === 'target') onStale?.()
      if (described.field === 'amount' || described.field === 'reason') setErrors({ [described.field]: described.message })
      else setFormError(described.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay
      open={open}
      onClose={close}
      title="Create refund"
      description={fixedReturn ? `For return request #${fixedReturn.id} on order ${fixedReturn.orderNumber}.` : 'Open a refund for a received return or a cancelled prepaid order.'}
      size="md"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="create-refund-form" loading={busy}>
            Create refund
          </Button>
        </>
      }
    >
      <form id="create-refund-form" onSubmit={submit} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        {fixedReturn ? (
          <p className="rounded-sm bg-beige/50 p-3 text-sm text-charcoal">
            {fixedReturn.productName} · Qty {fixedReturn.quantity} · line value {formatMoney(fixedReturn.unitPrice * fixedReturn.quantity)}
          </p>
        ) : (
          <>
            <SelectField
              label="Refund for"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as RefundTarget['kind'])
                setPicked(null)
                setErrors({})
              }}
            >
              <option value="return">A received return</option>
              <option value="order">A cancelled prepaid order</option>
            </SelectField>
            {kind === 'order' ? (
              <Notice>Cancelling a captured online order already opens a full refund. Open the existing refund from the list instead, and use this only when that one failed.</Notice>
            ) : null}
            <RefundTargetPicker
              key={kind}
              kind={kind}
              selected={target}
              onSelect={(t) => {
                setPicked(t)
                setErrors((prev) => ({ ...prev, target: undefined }))
              }}
            />
            {errors.target ? (
              <p role="alert" className="text-xs text-danger">
                {errors.target}
              </p>
            ) : null}
          </>
        )}

        {codTarget ? <Notice tone="warning">{COD_REFUND_EXPLANATION}</Notice> : null}

        <TextField
          label="Amount (optional)"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value)
            setErrors((prev) => ({ ...prev, amount: undefined }))
          }}
          error={errors.amount}
          placeholder={target?.kind === 'return' ? 'Line value less its share of the discount' : 'Everything still refundable'}
          hint={
            target && cap !== undefined
              ? `Still refundable on this payment: ${formatMoney(cap)}. Leave blank to use the default.`
              : 'Leave blank to use the default amount. Shipping and the cash on delivery fee are refunded only if you type a larger amount.'
          }
        />
        <TextAreaField
          label="Reason (optional)"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setErrors((prev) => ({ ...prev, reason: undefined }))
          }}
          error={errors.reason}
          hint="For your records. Defaults to the return number or “Order cancelled”."
        />
      </form>
    </Overlay>
  )
}

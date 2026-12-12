import { errorCode, errorMessage, fieldErrorMap } from '../../api/errors'
import type { BadgeTone } from '../../components/common/StatusBadge'
import { formatMoney } from '../../utils/format'
import type { Refund, RefundCreateInput, RefundStatus, RefundUpdateInput } from './types'

export const REFUND_STATUSES: RefundStatus[] = ['REQUESTED', 'APPROVED', 'PROCESSING', 'REFUNDED', 'FAILED']

/** Steps of the happy path; FAILED can end the workflow from any open step. */
export const REFUND_STEPS: RefundStatus[] = ['REQUESTED', 'APPROVED', 'PROCESSING', 'REFUNDED']

export const COD_REFUND_EXPLANATION =
  'Cash on delivery refund. The customer paid cash at the door, so no money moves through this system. Pay the customer back yourself (bank transfer, UPI or cash), then mark the refund as Refunded to record it. Nothing is sent to a payment gateway.'

export const ONLINE_REFUND_EXPLANATION =
  'Prepaid refund. No payment gateway is connected yet, so the money is returned outside the system, from your payment provider dashboard. Mark the refund as Refunded once it is done and, if you have it, record the provider refund id.'

export interface RefundActionMeta {
  status: RefundStatus
  label: string
  title: string
  variant: 'primary' | 'secondary' | 'danger'
  /** What happens, in plain words. */
  effect: string
  noteRequired: boolean
}

const META: Record<Exclude<RefundStatus, 'REQUESTED'>, RefundActionMeta> = {
  APPROVED: { status: 'APPROVED', label: 'Approve', title: 'Approve refund', variant: 'primary', effect: 'Confirms that this refund will be paid.', noteRequired: false },
  PROCESSING: { status: 'PROCESSING', label: 'Mark processing', title: 'Mark refund as processing', variant: 'secondary', effect: 'Records that the payout has been started.', noteRequired: false },
  REFUNDED: {
    status: 'REFUNDED',
    label: 'Mark refunded',
    title: 'Mark refund as refunded',
    variant: 'primary',
    effect: 'Records that the customer has been paid. The customer is e-mailed and the order moves to Refunded once every received return is refunded.',
    noteRequired: false,
  },
  FAILED: {
    status: 'FAILED',
    label: 'Mark failed',
    title: 'Mark refund as failed',
    variant: 'danger',
    effect: 'The payout did not happen. The amount and the return become available for a new refund.',
    noteRequired: true,
  },
}

const ORDER: RefundStatus[] = ['APPROVED', 'PROCESSING', 'REFUNDED', 'FAILED']

/** The buttons to show: only statuses the server lists in `allowedStatuses`, failure last. */
export function refundActions(allowed: RefundStatus[] | undefined): RefundActionMeta[] {
  const list = allowed ?? []
  return ORDER.filter((s) => list.includes(s)).map((s) => META[s as Exclude<RefundStatus, 'REQUESTED'>])
}

export function refundStatusTone(status: RefundStatus): BadgeTone | undefined {
  return status === 'PROCESSING' ? 'info' : undefined
}

export function refundMethodLabel(offline: boolean): string {
  return offline ? 'Cash on delivery (manual payout)' : 'Prepaid (online)'
}

export interface RefundStatusDraft {
  note: string
  providerRefundId: string
}

export interface RefundStatusErrors {
  note?: string
  providerRefundId?: string
}

/** The provider refund id only exists for an online payment's REFUNDED step. Never sent for cash on delivery. */
export function acceptsProviderRefundId(refund: Pick<Refund, 'offline'>, status: RefundStatus): boolean {
  return !refund.offline && status === 'REFUNDED'
}

export function validateRefundStatusChange(refund: Pick<Refund, 'offline'>, status: RefundStatus, draft: RefundStatusDraft): RefundStatusErrors {
  const errors: RefundStatusErrors = {}
  const note = draft.note.trim()
  if (status === 'FAILED' && !note) errors.note = 'A note is required to mark a refund as failed. Say what went wrong.'
  else if (note.length > 500) errors.note = 'The note must be at most 500 characters.'
  if (acceptsProviderRefundId(refund, status) && draft.providerRefundId.trim().length > 100) errors.providerRefundId = 'The provider refund id must be at most 100 characters.'
  return errors
}

export function refundUpdateRequest(refund: Pick<Refund, 'offline'>, status: RefundStatus, draft: RefundStatusDraft): RefundUpdateInput {
  const out: RefundUpdateInput = { status }
  if (draft.note.trim()) out.note = draft.note.trim()
  if (acceptsProviderRefundId(refund, status) && draft.providerRefundId.trim()) out.providerRefundId = draft.providerRefundId.trim()
  return out
}

export type AmountResult = { value: number | undefined; error?: undefined } | { value?: undefined; error: string }

/**
 * An optional amount typed by the admin. Blank means "let the server pick the default". Otherwise it must be a plain
 * positive number with at most 2 decimals and, when the refundable balance is known, not above it.
 */
export function parseRefundAmount(text: string, cap: number | undefined): AmountResult {
  const t = text.trim().replace(/,/g, '')
  if (t === '') return { value: undefined }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { error: 'Enter an amount such as 499 or 499.50 (at most 2 decimals).' }
  const value = Number(t)
  if (value <= 0) return { error: 'The amount must be greater than zero.' }
  if (cap !== undefined && Math.round(value * 100) > Math.round(cap * 100)) return { error: `The amount cannot be more than the refundable balance of ${formatMoney(cap)}.` }
  return { value }
}

/** The balance on the payment: the server's own figure when the order already has refunds, else the upper bound we know. */
export function refundableBalance(existing: Pick<Refund, 'orderId' | 'refundableRemaining'>[], orderId: number, upperBound: number | undefined): number | undefined {
  const found = existing.find((r) => r.orderId === orderId)
  return found ? found.refundableRemaining : upperBound
}

export function validateRefundReason(reason: string): string | undefined {
  return reason.trim().length > 500 ? 'The reason must be at most 500 characters.' : undefined
}

export function refundCreateRequest(target: { returnId: number } | { orderId: number }, amount: number | undefined, reason: string): RefundCreateInput {
  const out: RefundCreateInput = { ...target }
  if (amount !== undefined) out.amount = amount
  if (reason.trim()) out.reason = reason.trim()
  return out
}

export type RefundErrorField = 'amount' | 'reason' | 'note' | 'providerRefundId' | 'target'

export interface RefundActionError {
  message: string
  /** The order or refund changed under the admin's feet: reload what is on screen. */
  stale: boolean
  /** The form field the message belongs to, when there is one. */
  field?: RefundErrorField
}

const STALE = ['CONCURRENT_UPDATE', 'INVALID_REFUND_TRANSITION']

export function describeRefundError(error: unknown): RefundActionError {
  const code = errorCode(error)
  const message = errorMessage(error)
  switch (code) {
    case 'CONCURRENT_UPDATE':
      return { message: 'Someone else changed this order at the same moment, so nothing was saved. The latest version has been loaded; check it and try again.', stale: true }
    case 'INVALID_REFUND_TRANSITION':
      return { message: `${message} The refund has been reloaded so you can see its current status.`, stale: true }
    case 'REFUND_EXCEEDS_PAYMENT':
      return { message: `${message} Check the refundable balance and try a smaller amount.`, stale: false, field: 'amount' }
    case 'PROVIDER_REFUND_ID_TAKEN':
      return { message: 'That provider refund id is already recorded on another refund.', stale: false, field: 'providerRefundId' }
    case 'PROVIDER_REFUND_ID_NOT_ALLOWED':
      return { message, stale: false, field: 'providerRefundId' }
    case 'REASON_REQUIRED':
      return { message: 'A note is required to mark a refund as failed.', stale: false, field: 'note' }
    case 'REFUND_ALREADY_EXISTS':
      return { message: 'This return already has an open or completed refund. Open it from the refunds list instead of creating another.', stale: false, field: 'target' }
    case 'VALIDATION_FAILED': {
      const fields = fieldErrorMap(error)
      const labels = { amount: 'The amount', reason: 'The reason', note: 'The note', providerRefundId: 'The provider refund id' } as const
      const key = (Object.keys(labels) as (keyof typeof labels)[]).find((k) => fields[k])
      return key ? { message: `${labels[key]} ${fields[key]}.`.replace(/\.\.$/, '.'), stale: false, field: key } : { message, stale: false }
    }
    default:
      return { message, stale: code !== null && STALE.includes(code) }
  }
}

import { errorCode, errorMessage } from '../../api/errors'
import type { BadgeTone } from '../../components/common/StatusBadge'
import type { AdminReturn, ReturnAction, ReturnActionInput, ReturnStatus } from './types'

export const RETURN_STATUSES: ReturnStatus[] = ['REQUESTED', 'APPROVED', 'PICKED_UP', 'RECEIVED', 'CLOSED', 'REJECTED']

/** Steps of the happy path (a rejected request leaves it). */
export const RETURN_STEPS: ReturnStatus[] = ['REQUESTED', 'APPROVED', 'PICKED_UP', 'RECEIVED', 'CLOSED']

export function returnStatusTone(status: ReturnStatus): BadgeTone | undefined {
  return status === 'PICKED_UP' ? 'info' : undefined
}

export function returnTypeLabel(type: AdminReturn['type']): string {
  return type === 'EXCHANGE' ? 'Exchange' : 'Return'
}

export interface ReturnActionMeta {
  action: ReturnAction
  label: string
  title: string
  confirmLabel: string
  variant: 'primary' | 'secondary' | 'danger'
  effect: string
  noteRequired: boolean
}

const META: Record<ReturnAction, ReturnActionMeta> = {
  APPROVE: {
    action: 'APPROVE',
    label: 'Approve',
    title: 'Approve request',
    confirmLabel: 'Approve request',
    variant: 'primary',
    effect: 'The customer is e-mailed that the request was approved. Arrange the pickup next.',
    noteRequired: false,
  },
  REJECT: {
    action: 'REJECT',
    label: 'Reject',
    title: 'Reject request',
    confirmLabel: 'Reject request',
    variant: 'danger',
    effect: 'The customer is e-mailed the reason. If no other request of the order is open, the order goes back to Delivered.',
    noteRequired: true,
  },
  MARK_PICKED_UP: {
    action: 'MARK_PICKED_UP',
    label: 'Mark picked up',
    title: 'Mark as picked up',
    confirmLabel: 'Mark picked up',
    variant: 'secondary',
    effect: 'Records that the courier collected the goods from the customer.',
    noteRequired: false,
  },
  MARK_RECEIVED: {
    action: 'MARK_RECEIVED',
    label: 'Mark received',
    title: 'Mark as received',
    confirmLabel: 'Mark received',
    variant: 'primary',
    effect: 'Records that the goods are back with you. For a return, the refund can be opened next.',
    noteRequired: false,
  },
  CLOSE: {
    action: 'CLOSE',
    label: 'Close request',
    title: 'Close request',
    confirmLabel: 'Close request',
    variant: 'secondary',
    effect: 'Finishes the request. Nothing else can be done to it afterwards.',
    noteRequired: false,
  },
}

const ORDER: ReturnAction[] = ['APPROVE', 'MARK_PICKED_UP', 'MARK_RECEIVED', 'CLOSE', 'REJECT']

export function returnActionMeta(action: ReturnAction): ReturnActionMeta {
  return META[action]
}

/** The buttons to show: only what the server lists in `allowedActions`, in workflow order with Reject last. */
export function plannedActions(allowed: ReturnAction[] | undefined): ReturnActionMeta[] {
  const list = allowed ?? []
  return ORDER.filter((a) => list.includes(a)).map((a) => META[a])
}

export interface ReturnActionDraft {
  note: string
  restock: boolean
}

/** Inline validation message for the note, or undefined. */
export function validateReturnAction(action: ReturnAction, draft: ReturnActionDraft): string | undefined {
  const note = draft.note.trim()
  if (action === 'REJECT' && !note) return 'A note is required to reject a request. The customer sees it.'
  if (note.length > 1000) return 'The note must be at most 1000 characters.'
  return undefined
}

export function returnActionRequest(action: ReturnAction, draft: ReturnActionDraft): ReturnActionInput {
  const out: ReturnActionInput = { action }
  if (draft.note.trim()) out.note = draft.note.trim()
  if (action === 'MARK_RECEIVED') out.restock = draft.restock
  return out
}

/** A refund can be opened for a received (or closed) RETURN that has no refund yet; a failed refund does not count. */
export function canCreateRefund(r: Pick<AdminReturn, 'type' | 'status' | 'refunds'>): boolean {
  return r.type === 'RETURN' && (r.status === 'RECEIVED' || r.status === 'CLOSED') && !r.refunds.some((x) => x.status !== 'FAILED')
}

/** Why no refund can be opened, for the screen. Null when one can (or when the question does not arise yet). */
export function refundBlockedReason(r: Pick<AdminReturn, 'type' | 'status' | 'refunds'>): string | null {
  if (r.type === 'EXCHANGE') return 'Exchanges are not refunded. The replacement is shipped as a new order outside this system.'
  if (r.status === 'REJECTED') return null
  if (r.status !== 'RECEIVED' && r.status !== 'CLOSED') return 'A refund can be opened once the goods have been received.'
  if (r.refunds.some((x) => x.status !== 'FAILED')) return 'This request already has a refund. Work that refund instead of opening another.'
  return null
}

const STALE = ['CONCURRENT_UPDATE', 'INVALID_RETURN_TRANSITION']

export interface ReturnActionError {
  message: string
  stale: boolean
  /** True when the message belongs under the note field. */
  noteField: boolean
}

export function describeReturnError(error: unknown): ReturnActionError {
  const code = errorCode(error)
  if (code === 'CONCURRENT_UPDATE') {
    return { message: 'Someone else changed this order at the same moment, so nothing was saved. The latest version has been loaded; check it and try again.', stale: true, noteField: false }
  }
  if (code === 'INVALID_RETURN_TRANSITION') {
    return { message: `${errorMessage(error)} The request has been reloaded so you can see its current status.`, stale: true, noteField: false }
  }
  if (code === 'REASON_REQUIRED') return { message: 'A note is required to reject a request. The customer sees it.', stale: false, noteField: true }
  return { message: errorMessage(error), stale: code !== null && STALE.includes(code), noteField: false }
}

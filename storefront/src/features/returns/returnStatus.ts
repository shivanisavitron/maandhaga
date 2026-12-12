import { humanize, type Tone } from '../orders/status'

const STATUS: Record<string, { label: string; tone: Tone }> = {
  REQUESTED: { label: 'Requested', tone: 'neutral' },
  APPROVED: { label: 'Approved', tone: 'progress' },
  PICKED_UP: { label: 'Picked up', tone: 'progress' },
  RECEIVED: { label: 'Received', tone: 'progress' },
  CLOSED: { label: 'Completed', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
}

const REFUND_STATUS: Record<string, string> = {
  REQUESTED: 'Refund requested',
  APPROVED: 'Refund approved',
  PROCESSING: 'Refund processing',
  REFUNDED: 'Refunded',
  FAILED: 'Refund failed',
}

/** Steps of an accepted request, in order. A rejected request leaves this path (it is shown on its own). */
export const RETURN_STEPS = ['REQUESTED', 'APPROVED', 'PICKED_UP', 'RECEIVED', 'CLOSED'] as const

export function returnStatusLabel(status: string): string {
  return STATUS[status]?.label ?? humanize(status)
}

export function returnStatusTone(status: string): Tone {
  return STATUS[status]?.tone ?? 'neutral'
}

export function refundStatusLabel(status: string): string {
  return REFUND_STATUS[status] ?? humanize(status)
}

export function returnTypeLabel(type: string): string {
  return type === 'EXCHANGE' ? 'Exchange' : 'Return'
}

/** Index of the current step in RETURN_STEPS, or -1 for a rejected / unknown status. */
export function returnStepIndex(status: string): number {
  return (RETURN_STEPS as readonly string[]).indexOf(status)
}

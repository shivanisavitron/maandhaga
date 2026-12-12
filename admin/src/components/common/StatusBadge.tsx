import clsx from 'clsx'

export type BadgeTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info'

const toneClass: Record<BadgeTone, string> = {
  neutral: 'bg-beige text-muted',
  info: 'bg-beige text-charcoal',
  warning: 'bg-nude/50 text-charcoal',
  success: 'bg-success/10 text-success',
  danger: 'bg-danger/10 text-danger',
}

/** Tone for the status vocabularies used across the API (product, order, payment, refund, review, ...). */
const STATUS_TONE: Record<string, BadgeTone> = {
  ACTIVE: 'success',
  APPROVED: 'success',
  PUBLISHED: 'success',
  DELIVERED: 'success',
  CAPTURED: 'success',
  REFUNDED: 'success',
  COD_COLLECTED: 'success',
  SUBSCRIBED: 'success',
  RECEIVED: 'success',
  DRAFT: 'warning',
  PENDING: 'warning',
  PLACED: 'warning',
  PENDING_PAYMENT: 'warning',
  REQUESTED: 'warning',
  RETURN_REQUESTED: 'warning',
  COD_PENDING: 'warning',
  LOW_STOCK: 'warning',
  CONFIRMED: 'info',
  PROCESSING: 'info',
  SHIPPED: 'info',
  OUT_FOR_DELIVERY: 'info',
  ARCHIVED: 'neutral',
  EXPIRED: 'neutral',
  UNSUBSCRIBED: 'neutral',
  CLOSED: 'neutral',
  INACTIVE: 'neutral',
  BLOCKED: 'danger',
  CANCELLED: 'danger',
  REJECTED: 'danger',
  FAILED: 'danger',
  PAYMENT_FAILED: 'danger',
  OUT_OF_STOCK: 'danger',
}

export function statusLabel(status: string): string {
  const s = status.replace(/_/g, ' ').toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function StatusBadge({ status, label, tone, className }: { status: string; label?: string; tone?: BadgeTone; className?: string }) {
  const resolved = tone ?? STATUS_TONE[status] ?? 'neutral'
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', toneClass[resolved], className)}>
      {label ?? statusLabel(status)}
    </span>
  )
}

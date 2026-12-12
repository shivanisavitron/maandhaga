import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Card } from '../../../components/common/ui'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { refundMethodLabel, refundStatusTone } from '../logic'
import type { Refund } from '../types'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-charcoal">{children}</dd>
    </div>
  )
}

export function RefundStatusBadge({ status, className }: { status: Refund['status']; className?: string }) {
  return <StatusBadge status={status} tone={refundStatusTone(status)} className={className} />
}

export function RefundSummaryCard({ refund }: { refund: Refund }) {
  return (
    <Card className="p-5">
      <h2 className="font-serif text-2xl text-charcoal">Refund</h2>
      <p className="mt-3 font-serif text-4xl text-charcoal">{formatMoney(refund.amount)}</p>
      <p className="mt-1 text-sm text-muted">{refundMethodLabel(refund.offline)}</p>
      <dl className="mt-5 space-y-2 border-t border-nude/50 pt-4 text-sm">
        <Row label="Status">
          <RefundStatusBadge status={refund.status} />
        </Row>
        <Row label="Order">
          <Link to={`/orders/${refund.orderId}`} className="font-medium underline underline-offset-4">
            {refund.orderNumber}
          </Link>
        </Row>
        <Row label="For">
          {refund.returnId ? (
            <Link to={`/returns/${refund.returnId}`} className="font-medium underline underline-offset-4">
              Return request #{refund.returnId}
            </Link>
          ) : (
            'Cancelled order'
          )}
        </Row>
        {refund.providerRefundId ? <Row label="Provider refund id"><span className="font-mono text-xs">{refund.providerRefundId}</span></Row> : null}
        <Row label="Opened">
          <time dateTime={refund.createdAt}>{formatDateTime(refund.createdAt)}</time>
        </Row>
        {refund.processedAt ? (
          <Row label={refund.status === 'FAILED' ? 'Failed' : 'Completed'}>
            <time dateTime={refund.processedAt}>{formatDateTime(refund.processedAt)}</time>
          </Row>
        ) : null}
        {refund.actorName ? <Row label="Last changed by">{refund.actorName}</Row> : null}
      </dl>
      {refund.reason ? (
        <div className="mt-4 rounded-sm bg-beige/50 p-3 text-sm">
          <p className="text-xs uppercase tracking-wider text-muted">Reason and notes</p>
          <p className="mt-1 whitespace-pre-line text-charcoal">{refund.reason}</p>
        </div>
      ) : null}
    </Card>
  )
}

export function RefundSidebar({ refund }: { refund: Refund }) {
  return (
    <>
      <Card className="p-5">
        <h2 className="font-serif text-2xl text-charcoal">Customer</h2>
        <div className="mt-3 space-y-0.5 text-sm">
          <p className="font-medium text-charcoal">{refund.customerName ?? '–'}</p>
          {refund.customerEmail ? <p className="text-muted">{refund.customerEmail}</p> : null}
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="font-serif text-2xl text-charcoal">Payment</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label="Method">{refund.paymentProvider === 'COD' ? 'Cash on delivery' : 'Online'}</Row>
          <Row label="Status">
            <StatusBadge status={refund.paymentStatus} />
          </Row>
          <Row label="Paid">{formatMoney(refund.paymentAmount)}</Row>
          <Row label="Still refundable">{formatMoney(refund.refundableRemaining)}</Row>
        </dl>
        <p className="mt-3 text-xs text-muted">Refunds that failed do not count against what can be refunded.</p>
      </Card>
    </>
  )
}

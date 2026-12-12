import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Card } from '../../../components/common/ui'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { paymentMethodLabel, showPaymentStatus } from '../../orders/logic'
import { returnTypeLabel } from '../logic'
import type { AdminReturn } from '../types'

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-serif text-2xl text-charcoal">{children}</h2>
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-charcoal">{children}</dd>
    </div>
  )
}

export function ReturnItemCard({ detail }: { detail: AdminReturn }) {
  const variant = [detail.size && `Size ${detail.size}`, detail.color].filter(Boolean).join(' · ')
  return (
    <Card className="p-5">
      <SectionTitle>{returnTypeLabel(detail.type)} request</SectionTitle>
      <div className="mt-4 flex gap-5">
        {detail.imageUrl ? (
          <img src={detail.imageUrl} alt={detail.productName} width={120} height={160} loading="lazy" className="h-40 w-[120px] shrink-0 rounded-sm bg-beige object-cover" />
        ) : (
          <div className="h-40 w-[120px] shrink-0 rounded-sm bg-beige" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-lg font-medium text-charcoal">{detail.productName}</p>
          {variant ? <p className="text-sm text-muted">{variant}</p> : null}
          {detail.sku ? <p className="font-mono text-xs text-muted">{detail.sku}</p> : null}
          <p className="pt-2 text-sm text-charcoal">
            {detail.quantity} of {detail.orderedQuantity} {detail.orderedQuantity === 1 ? 'unit' : 'units'} · {formatMoney(detail.unitPrice)} each
          </p>
          <p className="text-sm text-muted">Line value {formatMoney(detail.unitPrice * detail.quantity)}</p>
        </div>
      </div>
      <dl className="mt-5 space-y-2 border-t border-nude/50 pt-4 text-sm">
        <Row label="Reason">{detail.reasonLabel}</Row>
        <Row label="Requested">
          <time dateTime={detail.createdAt}>{formatDateTime(detail.createdAt)}</time>
        </Row>
        {detail.restockedQuantity !== undefined ? (
          <Row label="Put back in stock">
            {detail.restockedQuantity} {detail.restockedQuantity === 1 ? 'unit' : 'units'}
          </Row>
        ) : null}
      </dl>
      {detail.comments ? (
        <div className="mt-4 rounded-sm bg-beige/50 p-3 text-sm">
          <p className="text-xs uppercase tracking-wider text-muted">Customer comments</p>
          <p className="mt-1 whitespace-pre-line text-charcoal">{detail.comments}</p>
        </div>
      ) : null}
      {detail.adminNote ? (
        <div className="mt-3 rounded-sm border border-nude/50 p-3 text-sm">
          <p className="text-xs uppercase tracking-wider text-muted">Latest note from the store</p>
          <p className="mt-1 whitespace-pre-line text-charcoal">{detail.adminNote}</p>
        </div>
      ) : null}
      {detail.type === 'EXCHANGE' ? (
        <p className="mt-4 text-sm text-muted">This is an exchange. It follows the same steps as a return, but it is never refunded and does not change the order to Returned.</p>
      ) : null}
    </Card>
  )
}

export function ReturnSidebar({ detail }: { detail: AdminReturn }) {
  return (
    <>
      <Card className="p-5">
        <SectionTitle>Customer</SectionTitle>
        <div className="mt-3 space-y-0.5 text-sm">
          <p className="font-medium text-charcoal">
            {detail.customerId ? (
              <Link to={`/customers/${detail.customerId}`} className="underline-offset-4 hover:underline">
                {detail.customerName ?? 'Customer'}
              </Link>
            ) : (
              (detail.customerName ?? '–')
            )}
          </p>
          {detail.customerEmail ? <p className="text-muted">{detail.customerEmail}</p> : null}
          {detail.customerPhone ? <p className="text-muted">{detail.customerPhone}</p> : null}
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle>Order</SectionTitle>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label="Order">
            <Link to={`/orders/${detail.orderId}`} className="font-medium underline underline-offset-4">
              {detail.orderNumber}
            </Link>
          </Row>
          <Row label="Order status">
            <StatusBadge status={detail.orderStatus} />
          </Row>
          <Row label="Payment">{paymentMethodLabel(detail.paymentMethod)}</Row>
          {showPaymentStatus(detail.orderStatus) ? (
            <Row label="Payment status">
              <StatusBadge status={detail.paymentStatus} />
            </Row>
          ) : null}
          <Row label="Order total">{formatMoney(detail.orderTotal)}</Row>
          {detail.deliveredAt ? (
            <Row label="Delivered">
              <time dateTime={detail.deliveredAt}>{formatDateTime(detail.deliveredAt)}</time>
            </Row>
          ) : null}
        </dl>
      </Card>
    </>
  )
}

export function ReturnRefundsCard({ detail, note, children }: { detail: AdminReturn; note?: string | null; children?: ReactNode }) {
  return (
    <div className="space-y-3 border-t border-nude/50 pt-4">
      <h3 className="font-serif text-xl text-charcoal">Refunds</h3>
      {detail.refunds.length === 0 ? (
        <p className="text-sm text-muted">{detail.type === 'EXCHANGE' ? 'Exchanges have no refund.' : 'No refund has been opened for this request.'}</p>
      ) : (
        <ul className="divide-y divide-nude/40 text-sm">
          {detail.refunds.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <Link to={`/refunds/${r.id}`} className="font-medium text-charcoal underline underline-offset-4">
                Refund #{r.id}
              </Link>
              <span className="flex items-center gap-3">
                <span className="text-charcoal">{formatMoney(r.amount)}</span>
                <StatusBadge status={r.status} tone={r.status === 'PROCESSING' ? 'info' : undefined} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {note ? <p className="text-sm text-muted">{note}</p> : null}
      {children}
    </div>
  )
}

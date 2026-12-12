import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Card } from '../../../components/common/ui'
import { formatDateTime, formatMoney } from '../../../utils/format'
import { paymentMethodLabel, showPaymentStatus } from '../logic'
import type { AdminOrder, Order, OrderHistoryEntry, Shipment } from '../types'

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-serif text-2xl text-charcoal">{children}</h2>
}

export function OrderItemsCard({ order }: { order: Order }) {
  return (
    <Card className="p-5">
      <SectionTitle>Items</SectionTitle>
      <ul className="mt-3 divide-y divide-nude/40">
        {order.items.map((item) => (
          <li key={item.id} className="flex gap-4 py-4">
            {item.imageUrl ? (
              <img src={item.imageUrl} alt={item.productName} width={72} height={96} loading="lazy" className="h-24 w-[72px] shrink-0 rounded-sm bg-beige object-cover" />
            ) : (
              <div className="h-24 w-[72px] shrink-0 rounded-sm bg-beige" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-charcoal">{item.productName}</p>
              <p className="mt-0.5 text-sm text-muted">{[item.size && `Size ${item.size}`, item.color].filter(Boolean).join(' · ') || '–'}</p>
              {item.sku ? <p className="mt-0.5 font-mono text-xs text-muted">{item.sku}</p> : null}
              <p className="mt-1 text-sm text-muted">
                {formatMoney(item.unitPrice)} × {item.quantity}
              </p>
            </div>
            <p className="shrink-0 font-medium text-charcoal">{formatMoney(item.lineTotal)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-2 space-y-1.5 border-t border-nude/50 pt-4 text-sm">
        <Row label="Subtotal" value={formatMoney(order.subtotal)} />
        {order.discount > 0 ? <Row label={order.couponCode ? `Discount (${order.couponCode})` : 'Discount'} value={`− ${formatMoney(order.discount)}`} /> : null}
        <Row label="Shipping" value={order.shipping > 0 ? formatMoney(order.shipping) : 'Free'} />
        {order.codFee > 0 ? <Row label="Cash on delivery fee" value={formatMoney(order.codFee)} /> : null}
        <div className="flex justify-between border-t border-nude/50 pt-2 text-base font-medium text-charcoal">
          <dt>Total</dt>
          <dd>{formatMoney(order.total)}</dd>
        </div>
        {order.taxIncluded !== undefined ? <Row label="GST included in total" value={formatMoney(order.taxIncluded)} muted /> : null}
      </dl>
    </Card>
  )
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${muted ? 'text-xs text-muted' : 'text-muted'}`}>
      <dt>{label}</dt>
      <dd className={muted ? '' : 'text-charcoal'}>{value}</dd>
    </div>
  )
}

export function StatusTimeline({ history }: { history: OrderHistoryEntry[] }) {
  return (
    <Card className="p-5">
      <SectionTitle>Status history</SectionTitle>
      {history.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No history recorded.</p>
      ) : (
        <ol className="mt-4 space-y-5 border-l border-nude pl-5">
          {history.map((h) => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[25px] top-1.5 size-2 rounded-full bg-charcoal" aria-hidden="true" />
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={h.toStatus} />
                {h.fromStatus ? <span className="text-xs text-muted">from {h.fromStatus.replace(/_/g, ' ').toLowerCase()}</span> : null}
              </div>
              {h.note ? <p className="mt-1 text-sm text-charcoal">{h.note}</p> : null}
              <p className="mt-0.5 text-xs text-muted">
                <time dateTime={h.at}>{formatDateTime(h.at)}</time>
                {h.actorName ? ` · ${h.actorName}` : ' · System'}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function ShipmentLine({ shipment }: { shipment: Shipment }) {
  return (
    <li className="rounded-sm bg-beige/50 p-3 text-sm">
      <p className="font-medium text-charcoal">{shipment.courier}</p>
      {shipment.trackingNumber ? <p className="font-mono text-xs text-muted">{shipment.trackingNumber}</p> : null}
      {shipment.trackingUrl ? (
        <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-charcoal underline underline-offset-4">
          Track shipment
        </a>
      ) : null}
      <p className="mt-1 text-xs text-muted">
        {shipment.status ? `${shipment.status.replace(/_/g, ' ').toLowerCase()} · ` : ''}
        {shipment.shippedAt ? `Shipped ${formatDateTime(shipment.shippedAt)}` : ''}
        {shipment.deliveredAt ? ` · Delivered ${formatDateTime(shipment.deliveredAt)}` : ''}
      </p>
    </li>
  )
}

export function OrderSidebar({ detail }: { detail: AdminOrder }) {
  const { order, customer, payment, shipments } = detail
  const a = order.shippingAddress
  return (
    <>
      <Card className="p-5">
        <SectionTitle>Customer</SectionTitle>
        <div className="mt-3 space-y-0.5 text-sm">
          <p className="font-medium text-charcoal">
            <Link to={`/customers/${customer.id}`} className="underline-offset-4 hover:underline">
              {customer.name}
            </Link>
          </p>
          <p className="text-muted">{customer.email}</p>
          {customer.phone || order.customerPhone ? <p className="text-muted">{customer.phone ?? order.customerPhone}</p> : null}
        </div>
        {order.customerNote ? (
          <div className="mt-4 rounded-sm bg-beige/50 p-3 text-sm">
            <p className="text-xs uppercase tracking-wider text-muted">Customer note</p>
            <p className="mt-1 text-charcoal">{order.customerNote}</p>
          </div>
        ) : null}
      </Card>

      <Card className="p-5">
        <SectionTitle>Shipping address</SectionTitle>
        <address className="mt-3 space-y-0.5 text-sm not-italic text-charcoal">
          <p className="font-medium">{a.fullName}</p>
          <p>{a.line1}</p>
          {a.line2 ? <p>{a.line2}</p> : null}
          {a.landmark ? <p className="text-muted">Near {a.landmark}</p> : null}
          <p>
            {a.city}, {a.state} {a.pincode}
          </p>
          {a.phone ? <p className="text-muted">{a.phone}</p> : null}
        </address>
      </Card>

      <Card className="p-5">
        <SectionTitle>Payment</SectionTitle>
        <dl className="mt-3 space-y-1.5 text-sm">
          <Row label="Method" value={paymentMethodLabel(order.paymentMethod)} />
          {showPaymentStatus(order.status) ? (
            <div className="flex items-center justify-between gap-4 text-muted">
              <dt>Status</dt>
              <dd>
                <StatusBadge status={payment?.status ?? order.paymentStatus} />
              </dd>
            </div>
          ) : null}
          <Row label="Amount" value={formatMoney(payment?.amount ?? order.total)} />
          {payment?.capturedAt ? <Row label="Collected" value={formatDateTime(payment.capturedAt)} /> : null}
          {payment?.failureReason ? <Row label="Failure" value={payment.failureReason} /> : null}
        </dl>
      </Card>

      <Card className="p-5">
        <SectionTitle>Shipment</SectionTitle>
        {shipments.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Not shipped yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {shipments.map((s) => (
              <ShipmentLine key={s.id} shipment={s} />
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}

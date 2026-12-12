import type { Tracking } from '../types'
import { formatDateTime, safeTrackingUrl } from '../format'
import { orderStatusLabel } from '../status'

/** Status timeline (oldest first, as the API sends it) plus the courier block when the order has a shipment. */
export function OrderTimeline({ tracking }: { tracking: Tracking }) {
  const shipment = tracking.shipment
  const trackingUrl = safeTrackingUrl(shipment?.trackingUrl)
  const last = tracking.history.length - 1
  return (
    <div>
      {shipment ? (
        <div className="mb-8 border border-nude bg-beige/40 p-5 text-sm">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">Shipment</p>
          <p className="mt-2 text-charcoal">
            {shipment.courier}
            {shipment.trackingNumber ? <> &middot; Tracking number <span className="font-medium">{shipment.trackingNumber}</span></> : null}
          </p>
          {trackingUrl ? (
            <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline mt-4">
              Track your package
            </a>
          ) : null}
        </div>
      ) : null}

      {tracking.history.length === 0 ? (
        <p className="text-sm text-muted">No updates yet.</p>
      ) : (
        <ol aria-label="Order status history" className="relative space-y-6 border-l border-nude pl-6">
          {tracking.history.map((h, i) => (
            <li key={`${h.at}-${i}`} className="relative" aria-current={i === last ? 'step' : undefined}>
              <span
                aria-hidden="true"
                className={`absolute -left-[1.9375rem] top-1.5 h-2.5 w-2.5 rounded-full border ${i === last ? 'border-charcoal bg-charcoal' : 'border-nude bg-brand-white'}`}
              />
              <p className={`text-sm ${i === last ? 'font-medium text-charcoal' : 'text-charcoal'}`}>{orderStatusLabel(h.toStatus)}</p>
              {h.note ? <p className="mt-0.5 text-sm text-muted">{h.note}</p> : null}
              <p className="mt-0.5 text-xs text-muted">
                <time dateTime={h.at}>{formatDateTime(h.at)}</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

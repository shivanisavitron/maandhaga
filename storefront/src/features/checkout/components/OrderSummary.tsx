import { Link } from 'react-router-dom'
import { Skeleton } from '../../../components/common/feedback'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { mediaUrl } from '../../../utils/url'
import { FreeShippingProgress } from '../../cart/components/FreeShippingProgress'
import { PriceBreakdown } from '../../cart/components/PriceBreakdown'
import type { SummaryModel } from '../summaryModel'

interface OrderSummaryProps {
  model: SummaryModel | null
  loading?: boolean
  /** Free-shipping figures of a quote; omitted on the confirmation page. */
  shipping?: { freeShippingThreshold: number; amountToFreeShipping: number }
  /** "Edit bag" link (checkout only). */
  editable?: boolean
  className?: string
}

/** Items and server-computed totals of a quote or a placed order. */
export function OrderSummary({ model, loading, shipping, editable, className }: OrderSummaryProps) {
  return (
    <section aria-label="Order summary" className={cn('bg-beige/50 p-6', className)}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl text-charcoal">Order summary</h2>
        {editable ? (
          <Link to="/cart" className="text-xs text-muted underline underline-offset-4 hover:text-charcoal">
            Edit bag
          </Link>
        ) : null}
      </div>

      {!model ? (
        <div role="status" aria-label="Loading order summary" className="mt-6 space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : (
        <div className={cn('transition-opacity', loading && 'opacity-60')} aria-busy={loading || undefined}>
          <ul className="mt-6 divide-y divide-nude/60">
            {model.lines.map((l) => {
              const image = mediaUrl(l.imageUrl)
              const detail = [l.size ? `Size ${l.size}` : null, l.color].filter(Boolean).join(' / ')
              return (
                <li key={l.key} className="flex gap-4 py-3">
                  <span className="h-20 w-16 shrink-0 overflow-hidden bg-brand-white">
                    {image ? <img src={image} alt="" width={64} height={80} loading="lazy" className="h-full w-full object-cover" /> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-base leading-snug text-charcoal">{l.name}</p>
                    <p className="mt-0.5 text-xs text-muted">{[detail, `Qty ${l.quantity}`].filter(Boolean).join(' / ')}</p>
                    {l.warning ? <p className="mt-1 text-xs text-danger">{l.warning}</p> : null}
                  </div>
                  <p className="text-sm text-charcoal">{formatMoney(l.lineTotal)}</p>
                </li>
              )
            })}
          </ul>
          <div className="mt-5 space-y-5 border-t border-nude pt-5">
            {shipping ? (
              <FreeShippingProgress summary={{ ...shipping, subtotal: model.subtotal }} />
            ) : null}
            <PriceBreakdown
              subtotal={model.subtotal}
              discount={model.discount}
              shipping={model.shipping}
              codFee={model.codFee}
              total={model.total}
              taxIncluded={model.taxIncluded}
              couponCode={model.couponCode}
            />
          </div>
        </div>
      )}
    </section>
  )
}

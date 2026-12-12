import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'

interface PriceBreakdownProps {
  subtotal: number
  discount: number
  shipping: number
  total: number
  codFee?: number
  taxIncluded?: number
  couponCode?: string
  className?: string
}

/** Subtotal / discount / shipping / fee / total, every figure straight from the server's summary or quote. */
export function PriceBreakdown({ subtotal, discount, shipping, total, codFee = 0, taxIncluded = 0, couponCode, className }: PriceBreakdownProps) {
  const row = 'flex items-baseline justify-between gap-4 text-sm'
  return (
    <dl className={cn('space-y-3', className)}>
      <div className={row}>
        <dt className="text-muted">Subtotal</dt>
        <dd className="text-charcoal">{formatMoney(subtotal)}</dd>
      </div>
      {discount > 0 ? (
        <div className={row}>
          <dt className="text-muted">Discount{couponCode ? ` (${couponCode})` : ''}</dt>
          <dd className="text-success">&minus;{formatMoney(discount)}</dd>
        </div>
      ) : null}
      <div className={row}>
        <dt className="text-muted">Shipping</dt>
        <dd className="text-charcoal">{shipping > 0 ? formatMoney(shipping) : 'Free'}</dd>
      </div>
      {codFee > 0 ? (
        <div className={row}>
          <dt className="text-muted">Cash on delivery fee</dt>
          <dd className="text-charcoal">{formatMoney(codFee)}</dd>
        </div>
      ) : null}
      <div className="flex items-baseline justify-between gap-4 border-t border-nude pt-4">
        <dt className="text-xs uppercase tracking-[0.16em] text-charcoal">Total</dt>
        <dd className="font-serif text-2xl text-charcoal">{formatMoney(total)}</dd>
      </div>
      {taxIncluded > 0 ? <p className="text-xs text-muted">Includes GST of {formatMoney(taxIncluded)}.</p> : null}
    </dl>
  )
}

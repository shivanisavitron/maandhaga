import { cn } from '../../utils/cn'
import { formatDiscount, formatMoney } from '../../utils/formatMoney'

interface PriceDisplayProps {
  price: number
  mrp?: number
  discountPct?: number
  size?: 'sm' | 'lg'
  className?: string
}

/** Sale price, struck-through MRP and "NN% off" (only when the MRP is really higher than the price). */
export function PriceDisplay({ price, mrp, discountPct, size = 'sm', className }: PriceDisplayProps) {
  const hasDiscount = typeof mrp === 'number' && mrp > price
  const pct = hasDiscount ? (formatDiscount(discountPct) ?? formatDiscount(((mrp - price) / mrp) * 100)) : null
  return (
    <p className={cn('flex flex-wrap items-baseline gap-x-2', className)}>
      <span className="sr-only">Price</span>
      <span className={cn('text-charcoal', size === 'lg' ? 'font-serif text-3xl' : 'text-sm font-medium')}>{formatMoney(price)}</span>
      {hasDiscount ? (
        <>
          <span className="sr-only">Original price</span>
          <s className={cn('text-muted', size === 'lg' ? 'text-base' : 'text-xs')}>{formatMoney(mrp)}</s>
          {pct ? <span className={cn('tracking-wide text-charcoal', size === 'lg' ? 'text-sm' : 'text-xs')}>{pct}</span> : null}
        </>
      ) : null}
    </p>
  )
}

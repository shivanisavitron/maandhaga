import { Link } from 'react-router-dom'
import { PriceDisplay } from '../../../components/common/PriceDisplay'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { mediaUrl } from '../../../utils/url'
import { stockNote, type CartLineModel } from '../cartLogic'

interface LineStepperProps {
  name: string
  value: number
  max: number
  disabled?: boolean
  onChange: (value: number) => void
}

/**
 * Compact quantity stepper. "+" stops at `max`; "-" is always allowed down to 1 (lowering is never blocked by stock) and
 * snaps a quantity that is above the available stock straight to it.
 */
export function LineStepper({ name, value, max, disabled, onChange }: LineStepperProps) {
  const button =
    'flex h-9 w-9 items-center justify-center text-base text-charcoal transition-colors hover:bg-beige disabled:cursor-not-allowed disabled:opacity-40'
  const down = Math.max(1, Math.min(value - 1, max > 0 ? max : value - 1))
  return (
    <div className="inline-flex items-center border border-nude" role="group" aria-label={`Quantity of ${name}`}>
      <button type="button" className={button} aria-label={`Decrease quantity of ${name}`} disabled={disabled || value <= 1} onClick={() => onChange(down)}>
        &minus;
      </button>
      <output aria-live="polite" className="flex h-9 w-9 items-center justify-center text-sm text-charcoal">
        {value}
      </output>
      <button type="button" className={button} aria-label={`Increase quantity of ${name}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  )
}

interface CartLineProps {
  line: CartLineModel
  compact?: boolean
  pending?: boolean
  highlighted?: boolean
  onQuantity: (quantity: number) => void
  onRemove: () => void
  /** Called when the product link is followed (the drawer closes itself). */
  onNavigate?: () => void
}

/** One bag line, shared by the drawer (`compact`) and the cart page: image, name, options, price, stepper, remove, warnings. */
export function CartLine({ line, compact, pending, highlighted, onQuantity, onRemove, onNavigate }: CartLineProps) {
  const image = mediaUrl(line.imageUrl)
  const detail = [line.size ? `Size ${line.size}` : null, line.color].filter(Boolean).join(' / ')
  const note = stockNote(line)
  const href = line.slug ? `/product/${line.slug}` : null
  const name = href ? (
    <Link to={href} onClick={onNavigate} className="hover:underline hover:underline-offset-4">
      {line.productName}
    </Link>
  ) : (
    line.productName
  )

  return (
    <li className={cn('flex gap-4 py-5', highlighted && 'bg-beige/60', pending && 'opacity-60 transition-opacity')} aria-busy={pending || undefined}>
      <span className={cn('shrink-0 overflow-hidden bg-beige', compact ? 'h-24 w-20' : 'h-32 w-24 sm:h-40 sm:w-32')}>
        {image ? (
          <img src={image} alt="" width={compact ? 80 : 128} height={compact ? 96 : 160} loading="lazy" className="h-full w-full object-cover" />
        ) : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={cn('font-serif leading-snug text-charcoal', compact ? 'text-lg' : 'text-xl')}>{name}</p>
            {detail ? <p className="mt-1 text-xs text-muted">{detail}</p> : null}
            {line.unitPrice !== undefined ? <PriceDisplay price={line.unitPrice} mrp={line.mrp} className="mt-1" /> : null}
          </div>
          {line.lineTotal !== undefined ? (
            <p className="shrink-0 text-sm text-charcoal">
              <span className="sr-only">Line total </span>
              {formatMoney(line.lineTotal)}
            </p>
          ) : null}
        </div>

        {note ? <p className="mt-2 text-xs text-charcoal">{note}</p> : null}
        {line.warnings.length > 0 ? (
          <ul className="mt-2 space-y-1" aria-label={`Notices for ${line.productName}`}>
            {line.warnings.map((w) => (
              <li key={w.code} className="text-xs text-danger">
                {w.message}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          {line.purchasable ? (
            <LineStepper name={line.productName} value={line.quantity} max={line.maxQuantity} disabled={pending} onChange={onQuantity} />
          ) : (
            <p className="text-xs text-muted">Quantity {line.quantity}</p>
          )}
          <button
            type="button"
            onClick={onRemove}
            disabled={pending}
            aria-label={`Remove ${line.productName} from bag`}
            className="text-xs text-muted underline underline-offset-4 transition-colors hover:text-charcoal disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  )
}

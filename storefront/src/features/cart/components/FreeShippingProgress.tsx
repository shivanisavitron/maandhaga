import type { CartSummary } from '../../../types/cart'
import { formatMoney } from '../../../utils/formatMoney'
import { freeShippingProgress } from '../cartLogic'

/** "Add Rs X more for free shipping" with a progress bar; every number comes from the server summary. */
export function FreeShippingProgress({ summary }: { summary: Pick<CartSummary, 'freeShippingThreshold' | 'amountToFreeShipping' | 'subtotal'> }) {
  const progress = freeShippingProgress(summary)
  if (!progress) return null
  const percent = Math.round(progress.ratio * 100)
  return (
    <div>
      <p className="text-xs text-charcoal">
        {progress.unlocked ? 'You have unlocked free shipping.' : `Add ${formatMoney(progress.remaining)} more to get free shipping.`}
      </p>
      <div
        role="progressbar"
        aria-label="Progress towards free shipping"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-1 w-full bg-beige"
      >
        <div className="h-full bg-charcoal transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

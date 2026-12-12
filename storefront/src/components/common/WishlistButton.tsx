import { useWishlistToggle } from '../../features/wishlist/hooks'
import { cn } from '../../utils/cn'
import { HeartIcon } from './icons'

interface WishlistButtonProps {
  productId: number
  productName: string
  /** `icon` is the round overlay on a product card, `full` the labelled button on the product page. */
  variant?: 'icon' | 'full'
  className?: string
}

export function WishlistButton({ productId, productName, variant = 'icon', className }: WishlistButtonProps) {
  const { active, pending, error, toggle } = useWishlistToggle(productId)
  const label = active ? `Remove ${productName} from wishlist` : `Add ${productName} to wishlist`

  if (variant === 'full') {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          aria-pressed={active}
          aria-label={label}
          className="btn btn-outline w-full"
        >
          <HeartIcon size={18} filled={active} />
          {active ? 'Saved to wishlist' : 'Add to wishlist'}
        </button>
        {error ? (
          <p role="alert" className="field-error">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={active}
      aria-label={label}
      title={error ?? undefined}
      className={cn(
        'flex h-9 w-9 items-center justify-center bg-brand-white/90 text-charcoal transition-colors duration-200 hover:bg-brand-white disabled:opacity-60',
        className,
      )}
    >
      <HeartIcon size={18} filled={active} />
    </button>
  )
}

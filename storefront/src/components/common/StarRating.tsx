import { StarIcon } from './icons'

export function StarRating({ rating, count, size = 14 }: { rating: number; count?: number; size?: number }) {
  const rounded = Math.round(rating)
  return (
    <span className="inline-flex items-center gap-1 text-charcoal">
      <span role="img" aria-label={`Rated ${rating.toFixed(1)} out of 5`} className="inline-flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <StarIcon key={n} size={size} filled={n <= rounded} />
        ))}
      </span>
      {typeof count === 'number' ? <span className="text-xs text-muted">({count})</span> : null}
    </span>
  )
}

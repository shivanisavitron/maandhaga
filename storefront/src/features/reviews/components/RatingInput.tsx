import { StarIcon } from '../../../components/common/icons'

interface RatingInputProps {
  value: number
  onChange: (rating: number) => void
  error?: string
  /** Unique radio group name. */
  name?: string
}

/** Star picker built on native radio buttons, so the arrow keys, Tab and screen readers behave as for any radio group. */
export function RatingInput({ value, onChange, error, name = 'rating' }: RatingInputProps) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="field-label">Your rating</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="relative cursor-pointer p-1 text-charcoal transition-transform duration-200 hover:scale-110">
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
            />
            <span className="block peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal">
              <StarIcon size={32} filled={n <= value} />
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

import { useId } from 'react'
import { cn } from '../../utils/cn'

export interface SizeChoice {
  label: string
  /** False when no in-stock variant exists for this size (with the current colour): shown struck through and disabled. */
  available: boolean
}

interface SizeSelectorProps {
  sizes: SizeChoice[]
  value: string | null
  onChange: (label: string) => void
  error?: string | null
  disabled?: boolean
}

/** Radio group of size pills (native radios: arrow keys, labels and focus work for free). */
export function SizeSelector({ sizes, value, onChange, error, disabled }: SizeSelectorProps) {
  const id = useId()
  const name = `size-${id}`
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="min-w-0">
      <legend className="field-label">
        Size{value ? <span className="ml-2 normal-case tracking-normal text-muted">{value}</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        {sizes.map((s) => (
          <label key={s.label} className={cn('relative', !s.available || disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
            <input
              type="radio"
              name={name}
              value={s.label}
              checked={value === s.label}
              disabled={!s.available || disabled}
              onChange={() => onChange(s.label)}
              className="peer sr-only"
              aria-label={s.available ? `Size ${s.label}` : `Size ${s.label}, out of stock`}
            />
            <span
              className={cn(
                'flex h-11 min-w-11 items-center justify-center border px-3 text-sm transition-colors duration-200',
                'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal',
                'peer-checked:border-charcoal peer-checked:bg-charcoal peer-checked:text-brand-white',
                s.available ? 'border-nude text-charcoal hover:border-charcoal' : 'border-nude text-muted line-through opacity-60',
                error && 'border-danger',
              )}
            >
              {s.label}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

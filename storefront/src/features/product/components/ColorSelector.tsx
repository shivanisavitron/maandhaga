import { useId } from 'react'
import type { ProductColor } from '../../../types/catalog'
import { cn } from '../../../utils/cn'

interface ColorSelectorProps {
  colors: ProductColor[]
  value: number | null
  onChange: (colorId: number) => void
  isAvailable: (colorId: number) => boolean
  error?: string | null
}

/** Radio group of colour swatches; the selected colour name is shown next to the label. */
export function ColorSelector({ colors, value, onChange, isAvailable, error }: ColorSelectorProps) {
  const id = useId()
  const name = `color-${id}`
  const selected = colors.find((c) => c.id === value)
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="min-w-0">
      <legend className="field-label">
        Colour{selected ? <span className="ml-2 normal-case tracking-normal text-muted">{selected.name}</span> : null}
      </legend>
      <div className="flex flex-wrap gap-3">
        {colors.map((c) => {
          const available = isAvailable(c.id)
          return (
            <label key={c.id} className={cn('relative', available ? 'cursor-pointer' : 'cursor-not-allowed')} title={available ? c.name : `${c.name} (out of stock)`}>
              <input
                type="radio"
                name={name}
                value={c.id}
                checked={value === c.id}
                onChange={() => onChange(c.id)}
                className="peer sr-only"
                aria-label={available ? c.name : `${c.name}, out of stock for this size`}
              />
              <span
                aria-hidden="true"
                className={cn(
                  'block h-9 w-9 rounded-full border border-nude ring-offset-2 transition-shadow',
                  'peer-checked:ring-2 peer-checked:ring-charcoal peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-charcoal',
                  !available && 'opacity-40',
                  error && 'border-danger',
                )}
                style={{ backgroundColor: c.hexCode }}
              />
            </label>
          )
        })}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

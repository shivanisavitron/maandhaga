import { useId } from 'react'

interface QuantitySelectorProps {
  value: number
  min?: number
  max: number
  onChange: (value: number) => void
  disabled?: boolean
  label?: string
}

/** Stepper with a live value: minus/plus buttons are disabled at the bounds. */
export function QuantitySelector({ value, min = 1, max, onChange, disabled, label = 'Quantity' }: QuantitySelectorProps) {
  const id = useId()
  const step = 'flex h-11 w-11 items-center justify-center text-lg text-charcoal transition-colors hover:bg-beige disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div role="group" aria-labelledby={id}>
      <span id={id} className="field-label">
        {label}
      </span>
      <div className="inline-flex items-center border border-nude">
        <button type="button" className={step} aria-label="Decrease quantity" disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          &minus;
        </button>
        <output aria-live="polite" className="flex h-11 w-12 items-center justify-center text-sm text-charcoal">
          {value}
        </output>
        <button type="button" className={step} aria-label="Increase quantity" disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          +
        </button>
      </div>
    </div>
  )
}

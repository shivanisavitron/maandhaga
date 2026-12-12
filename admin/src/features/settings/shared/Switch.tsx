import clsx from 'clsx'

interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  /** Accessible name, e.g. "Active: Summer banner". */
  label: string
  disabled?: boolean
}

/** Accessible on/off switch (role="switch", keyboard operable). */
export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'border-charcoal bg-charcoal' : 'border-nude bg-beige',
      )}
    >
      <span className={clsx('inline-block size-4 rounded-full bg-brand-white shadow transition-transform duration-150', checked ? 'translate-x-6' : 'translate-x-1')} />
    </button>
  )
}

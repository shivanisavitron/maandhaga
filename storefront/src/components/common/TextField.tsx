import { useId, type InputHTMLAttributes, type Ref } from 'react'
import { cn } from '../../utils/cn'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
  ref?: Ref<HTMLInputElement>
}

/** Labelled input with an inline error (`aria-invalid` + `aria-describedby`). Works with react-hook-form `register`. */
export function TextField({ label, error, hint, className, id: idProp, ref, ...input }: TextFieldProps) {
  const generated = useId()
  const id = idProp ?? generated
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input id={id} ref={ref} className="field-input" aria-invalid={error ? 'true' : undefined} aria-describedby={describedBy} {...input} />
      {hint && !error ? (
        <p id={`${id}-hint`} className={cn('mt-1.5 text-xs text-muted')}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}

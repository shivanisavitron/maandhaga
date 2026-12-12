import clsx from 'clsx'
import { useId, type ComponentProps, type ReactNode } from 'react'

const control =
  'w-full rounded-sm border bg-brand-white px-3 text-sm text-charcoal placeholder:text-muted/70 transition-colors duration-150 hover:border-charcoal/40 focus:border-charcoal disabled:bg-beige/50 disabled:text-muted'

interface ShellProps {
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  className?: string
  hideLabel?: boolean
}

interface ShellRender {
  id: string
  describedBy?: string
  invalid: boolean
}

function FieldShell({ label, error, hint, required, className, hideLabel, children, ids }: ShellProps & { children: ReactNode; ids: ShellRender }) {
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={ids.id} className={clsx('text-xs font-medium uppercase tracking-wider text-muted', hideLabel && 'sr-only')}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${ids.id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${ids.id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function ids(base: string, error?: string, hint?: ReactNode): ShellRender {
  return { id: base, invalid: Boolean(error), describedBy: error ? `${base}-error` : hint ? `${base}-hint` : undefined }
}

type InputProps = Omit<ComponentProps<'input'>, 'className'> & ShellProps & { inputClassName?: string }

/** Text-like input. Works with react-hook-form's `register()` (ref is forwarded as a prop in React 19). */
export function TextField({ label, error, hint, required, className, hideLabel, inputClassName, id, ...rest }: InputProps) {
  const auto = useId()
  const i = ids(id ?? auto, error, hint)
  return (
    <FieldShell label={label} error={error} hint={hint} required={required} className={className} hideLabel={hideLabel} ids={i}>
      <input
        id={i.id}
        required={required}
        aria-invalid={i.invalid || undefined}
        aria-describedby={i.describedBy}
        className={clsx(control, 'h-10', error ? 'border-danger' : 'border-nude', inputClassName)}
        {...rest}
      />
    </FieldShell>
  )
}

type AreaProps = Omit<ComponentProps<'textarea'>, 'className'> & ShellProps

export function TextAreaField({ label, error, hint, required, className, hideLabel, id, rows = 4, ...rest }: AreaProps) {
  const auto = useId()
  const i = ids(id ?? auto, error, hint)
  return (
    <FieldShell label={label} error={error} hint={hint} required={required} className={className} hideLabel={hideLabel} ids={i}>
      <textarea
        id={i.id}
        rows={rows}
        required={required}
        aria-invalid={i.invalid || undefined}
        aria-describedby={i.describedBy}
        className={clsx(control, 'py-2', error ? 'border-danger' : 'border-nude')}
        {...rest}
      />
    </FieldShell>
  )
}

type SelectProps = Omit<ComponentProps<'select'>, 'className'> & ShellProps & { selectClassName?: string }

export function SelectField({ label, error, hint, required, className, hideLabel, selectClassName, id, children, ...rest }: SelectProps) {
  const auto = useId()
  const i = ids(id ?? auto, error, hint)
  return (
    <FieldShell label={label} error={error} hint={hint} required={required} className={className} hideLabel={hideLabel} ids={i}>
      <select
        id={i.id}
        required={required}
        aria-invalid={i.invalid || undefined}
        aria-describedby={i.describedBy}
        className={clsx(control, 'h-10', error ? 'border-danger' : 'border-nude', selectClassName)}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  )
}

type CheckProps = Omit<ComponentProps<'input'>, 'className' | 'type'> & { label: string; hint?: ReactNode; className?: string }

export function CheckboxField({ label, hint, className, id, ...rest }: CheckProps) {
  const auto = useId()
  const cid = id ?? auto
  return (
    <div className={clsx('flex items-start gap-2.5', className)}>
      <input id={cid} type="checkbox" aria-describedby={hint ? `${cid}-hint` : undefined} className="mt-0.5 size-4 shrink-0 cursor-pointer rounded-sm border-nude accent-charcoal" {...rest} />
      <label htmlFor={cid} className="cursor-pointer text-sm text-charcoal">
        {label}
        {hint ? (
          <span id={`${cid}-hint`} className="block text-xs text-muted">
            {hint}
          </span>
        ) : null}
      </label>
    </div>
  )
}

/** Search box used above tables. */
export function SearchInput({ value, onChange, placeholder = 'Search', label = 'Search', className }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string; className?: string }) {
  const inputId = useId()
  return (
    <div className={clsx('relative', className)}>
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      <svg className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="m21 21-4.3-4.3M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <input
        id={inputId}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={clsx(control, 'h-10 border-nude pl-9')}
      />
    </div>
  )
}

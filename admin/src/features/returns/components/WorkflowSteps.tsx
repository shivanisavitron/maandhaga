import clsx from 'clsx'
import { statusLabel } from '../../../components/common/StatusBadge'

interface Props {
  /** Steps of the happy path, in order. */
  steps: string[]
  current: string
  /** An end state outside the path (REJECTED / FAILED), shown after the steps. */
  terminal?: { status: string; tone: 'danger' }
  label: string
}

/** Where a request or refund is in its workflow. Read-only; the real controls are the action buttons. */
export function WorkflowSteps({ steps, current, terminal, label }: Props) {
  const currentIndex = steps.indexOf(current)
  const ended = terminal?.status === current
  return (
    <ol aria-label={label} className="flex flex-wrap gap-x-2 gap-y-3">
      {steps.map((step, i) => {
        const done = !ended && currentIndex > i
        const active = !ended && currentIndex === i
        return (
          <li key={step} aria-current={active ? 'step' : undefined} className="flex items-center gap-2 text-sm">
            <span
              className={clsx(
                'flex size-6 items-center justify-center rounded-full border text-xs transition-colors duration-150',
                done && 'border-charcoal bg-charcoal text-brand-white',
                active && 'border-charcoal text-charcoal',
                !done && !active && 'border-nude text-muted',
              )}
              aria-hidden="true"
            >
              {done ? '✓' : i + 1}
            </span>
            <span className={clsx(active ? 'font-medium text-charcoal' : done ? 'text-charcoal' : 'text-muted')}>
              {statusLabel(step)}
              {done ? <span className="sr-only"> (done)</span> : null}
              {active ? <span className="sr-only"> (current)</span> : null}
            </span>
            {i < steps.length - 1 ? <span className="hidden h-px w-5 bg-nude sm:block" aria-hidden="true" /> : null}
          </li>
        )
      })}
      {ended && terminal ? (
        <li aria-current="step" className="flex items-center gap-2 text-sm font-medium text-danger">
          <span aria-hidden="true">·</span>
          {statusLabel(terminal.status)}
          <span className="sr-only"> (current)</span>
        </li>
      ) : null}
    </ol>
  )
}

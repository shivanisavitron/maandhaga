import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton', className)} />
}

/** Error banner with an optional retry; announced to assistive tech. */
export function ErrorBanner({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div
      role="alert"
      className={cn('flex flex-wrap items-center justify-between gap-3 border border-danger bg-brand-white px-4 py-3 text-sm text-danger', className)}
    >
      <span>{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="underline underline-offset-4 hover:no-underline">
          Try again
        </button>
      ) : null}
    </div>
  )
}

export function SuccessBanner({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn('border border-success bg-brand-white px-4 py-3 text-sm text-success', className)}>
      {children}
    </div>
  )
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string
  message?: string
  action?: { label: string; to?: string; onClick?: () => void }
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <h2 className="font-serif text-3xl text-charcoal">{title}</h2>
      {message ? <p className="mt-3 text-sm text-muted">{message}</p> : null}
      {action ? (
        action.to ? (
          <Link to={action.to} className="btn btn-outline mt-8">
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className="btn btn-outline mt-8">
            {action.label}
          </button>
        )
      ) : null}
    </div>
  )
}

import { cn } from '../../utils/cn'
import { pageWindow } from '../../utils/pagination'

interface PaginationProps {
  /** 1-based current page. */
  page: number
  totalPages: number
  onChange: (page: number) => void
}

export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null
  const item = 'flex h-10 min-w-10 items-center justify-center border px-3 text-sm transition-colors duration-200'
  return (
    <nav aria-label="Pagination" className="mt-14 flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        className={cn(item, 'border-nude hover:border-charcoal disabled:cursor-not-allowed disabled:opacity-40')}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </button>
      {pageWindow(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-muted" aria-hidden="true">
            ...
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-label={`Page ${p}`}
            aria-current={p === page ? 'page' : undefined}
            className={cn(item, p === page ? 'border-charcoal bg-charcoal text-brand-white' : 'border-nude hover:border-charcoal')}
            onClick={() => onChange(p)}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className={cn(item, 'border-nude hover:border-charcoal disabled:cursor-not-allowed disabled:opacity-40')}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </nav>
  )
}

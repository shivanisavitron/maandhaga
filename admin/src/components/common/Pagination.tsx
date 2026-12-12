import { Button } from './ui'

export interface PaginationState {
  /** 0-based */
  page: number
  size: number
  totalItems: number
  totalPages: number
}

interface Props extends PaginationState {
  onPageChange: (page: number) => void
  onSizeChange?: (size: number) => void
  sizes?: number[]
  className?: string
}

export function Pagination({ page, size, totalItems, totalPages, onPageChange, onSizeChange, sizes = [20, 50, 100] }: Props) {
  const from = totalItems === 0 ? 0 : page * size + 1
  const to = Math.min(totalItems, (page + 1) * size)
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-nude/50 px-4 py-3 text-sm text-muted">
      <p aria-live="polite">
        {totalItems === 0 ? 'No results' : `Showing ${from}–${to} of ${totalItems}`}
      </p>
      <div className="flex items-center gap-3">
        {onSizeChange ? (
          <label className="flex items-center gap-2 text-xs">
            Rows
            <select
              value={size}
              onChange={(e) => onSizeChange(Number(e.target.value))}
              className="h-8 rounded-sm border border-nude bg-brand-white px-2 text-sm text-charcoal"
            >
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <span className="text-xs">
          Page {totalPages === 0 ? 0 : page + 1} of {totalPages}
        </span>
        <Button variant="secondary" size="sm" icon="chevronLeft" disabled={page <= 0} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
          Prev
        </Button>
        <Button variant="secondary" size="sm" disabled={page + 1 >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Next page">
          Next
        </Button>
      </div>
    </nav>
  )
}

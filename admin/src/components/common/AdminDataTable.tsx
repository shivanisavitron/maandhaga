import clsx from 'clsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { SearchInput } from './fields'
import { Icon } from './Icon'
import { Pagination, type PaginationState } from './Pagination'
import { Button, Card, EmptyState, ErrorBanner, Skeleton } from './ui'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  /** Makes the header a sort button; the value is what `onSortChange` receives. Needs `sort` + `onSortChange`. */
  sortKey?: string
  align?: 'left' | 'right' | 'center'
  className?: string
  /** Hidden below the `md` breakpoint to keep dense tables readable on phones. */
  hideOnMobile?: boolean
}

export interface RowAction<T> {
  label: string
  onClick?: (row: T) => void
  /** Render as a router link instead of a button. */
  href?: (row: T) => string
  danger?: boolean
  hidden?: (row: T) => boolean
  disabled?: (row: T) => boolean
}

export interface SortState {
  key: string
  direction: 'asc' | 'desc'
}

export interface AdminDataTableProps<T> {
  /** Accessible name of the table (also its visually hidden caption). */
  caption: string
  columns: Column<T>[]
  /** `undefined` = nothing loaded yet. */
  rows: T[] | undefined
  getRowId: (row: T) => string | number
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Server-side pagination (omit for short lists). */
  pagination?: PaginationState & { onPageChange: (page: number) => void; onSizeChange?: (size: number) => void }
  /** Server-side sorting: the parent owns `sort` and refetches in `onSortChange`. */
  sort?: SortState | null
  onSortChange?: (sort: SortState | null) => void
  /** Server-side search (debounced here; the parent refetches in `onChange`). */
  search?: { value: string; onChange: (value: string) => void; placeholder?: string; label?: string }
  /** Extra filter controls shown next to the search box. */
  filters?: ReactNode
  toolbarActions?: ReactNode
  rowActions?: (row: T) => RowAction<T>[]
  /** Name of a row for accessible action labels, e.g. the product name. */
  rowLabel?: (row: T) => string
  empty?: { title: string; message?: string; action?: ReactNode }
  /** Message when search/filters are active and nothing matches. */
  emptyFiltered?: { title: string; message?: string }
  filtersActive?: boolean
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' }

function SearchBox({ value, onChange, placeholder, label }: NonNullable<AdminDataTableProps<unknown>['search']>) {
  const [draft, setDraft] = useState(value)
  const debounced = useDebouncedValue(draft, 300)
  const emitted = useRef(value)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })
  // Follow external changes (e.g. "clear filters") but never overwrite what the user is still typing.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value
      setDraft(value)
    }
  }, [value])
  useEffect(() => {
    if (debounced !== emitted.current) {
      emitted.current = debounced
      onChangeRef.current(debounced)
    }
  }, [debounced])
  return <SearchInput value={draft} onChange={setDraft} placeholder={placeholder} label={label} className="min-w-56 flex-1 sm:max-w-sm" />
}

export function AdminDataTable<T>({
  caption,
  columns,
  rows,
  getRowId,
  loading,
  error,
  onRetry,
  pagination,
  sort,
  onSortChange,
  search,
  filters,
  toolbarActions,
  rowActions,
  rowLabel,
  empty = { title: 'Nothing here yet' },
  emptyFiltered = { title: 'No results', message: 'Try a different search or clear the filters.' },
  filtersActive,
}: AdminDataTableProps<T>) {
  const firstLoad = loading && !rows
  const refreshing = Boolean(loading && rows)
  const showToolbar = Boolean(search || filters || toolbarActions)
  const hasActions = Boolean(rowActions)
  const isFiltered = filtersActive ?? Boolean(search?.value)

  function toggleSort(key: string) {
    if (!onSortChange) return
    if (!sort || sort.key !== key) onSortChange({ key, direction: 'asc' })
    else if (sort.direction === 'asc') onSortChange({ key, direction: 'desc' })
    else onSortChange(null)
  }

  return (
    <Card className="overflow-hidden">
      {showToolbar ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-nude/50 p-4">
          {search ? <SearchBox {...search} /> : null}
          {filters}
          {toolbarActions ? <div className="ml-auto flex items-center gap-2">{toolbarActions}</div> : null}
        </div>
      ) : null}

      {error ? (
        <div className="p-4">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}

      {!(error && !rows) ? (
        <div className={clsx('overflow-x-auto transition-opacity duration-150', refreshing && 'opacity-60')} aria-busy={loading || undefined}>
          <table className="w-full min-w-max border-collapse text-sm md:min-w-full">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b border-nude/50 bg-beige/40">
                {columns.map((c) => {
                  const sortable = Boolean(c.sortKey && onSortChange)
                  const active = sortable && sort?.key === c.sortKey
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={active ? (sort?.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                      className={clsx('px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted', alignClass[c.align ?? 'left'], c.hideOnMobile && 'hidden md:table-cell')}
                    >
                      {sortable ? (
                        <button type="button" onClick={() => toggleSort(c.sortKey!)} className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-charcoal">
                          {c.header}
                          {active ? <Icon name={sort?.direction === 'asc' ? 'chevronUp' : 'chevronDown'} size={12} /> : null}
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  )
                })}
                {hasActions ? (
                  <th scope="col" className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-muted">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {firstLoad
                ? Array.from({ length: 6 }, (_, i) => (
                    <tr key={i} className="border-b border-nude/30">
                      {columns.map((c) => (
                        <td key={c.key} className={clsx('px-4 py-3.5', c.hideOnMobile && 'hidden md:table-cell')}>
                          <Skeleton className="h-4 w-full max-w-40" />
                        </td>
                      ))}
                      {hasActions ? (
                        <td className="px-4 py-3.5">
                          <Skeleton className="ml-auto h-4 w-16" />
                        </td>
                      ) : null}
                    </tr>
                  ))
                : (rows ?? []).map((row) => {
                    const actions = rowActions ? rowActions(row).filter((a) => !a.hidden?.(row)) : []
                    const name = rowLabel?.(row)
                    return (
                      <tr key={getRowId(row)} className="border-b border-nude/30 transition-colors duration-150 last:border-b-0 hover:bg-beige/30">
                        {columns.map((c) => (
                          <td key={c.key} className={clsx('px-4 py-3 align-middle', alignClass[c.align ?? 'left'], c.hideOnMobile && 'hidden md:table-cell', c.className)}>
                            {c.cell(row)}
                          </td>
                        ))}
                        {hasActions ? (
                          <td className="px-4 py-3 text-right align-middle">
                            <div className="flex items-center justify-end gap-1">
                              {actions.map((a) => {
                                const aria = name ? `${a.label} ${name}` : a.label
                                const cls = a.danger ? 'text-danger hover:bg-danger/5' : undefined
                                return a.href ? (
                                  <Link
                                    key={a.label}
                                    to={a.href(row)}
                                    aria-label={aria}
                                    className={clsx('inline-flex h-8 items-center rounded-sm px-2.5 text-xs font-medium text-charcoal transition-colors hover:bg-beige', cls)}
                                  >
                                    {a.label}
                                  </Link>
                                ) : (
                                  <Button key={a.label} variant="ghost" size="sm" aria-label={aria} className={cls} disabled={a.disabled?.(row)} onClick={() => a.onClick?.(row)}>
                                    {a.label}
                                  </Button>
                                )
                              })}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
            </tbody>
          </table>
          {!firstLoad && rows && rows.length === 0 && !error ? (
            isFiltered ? (
              <EmptyState title={emptyFiltered.title} message={emptyFiltered.message} />
            ) : (
              <EmptyState title={empty.title} message={empty.message} action={empty.action} />
            )
          ) : null}
        </div>
      ) : null}

      {pagination && rows ? (
        <Pagination
          page={pagination.page}
          size={pagination.size}
          totalItems={pagination.totalItems}
          totalPages={pagination.totalPages}
          onPageChange={pagination.onPageChange}
          onSizeChange={pagination.onSizeChange}
        />
      ) : null}
    </Card>
  )
}

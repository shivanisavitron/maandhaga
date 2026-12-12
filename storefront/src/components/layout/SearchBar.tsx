import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { catalogApi } from '../../api/catalog'
import { useDebounced } from '../../hooks/useDebounced'
import type { ProductSuggestion } from '../../types/catalog'
import { cn } from '../../utils/cn'
import { formatMoney } from '../../utils/formatMoney'
import { mediaUrl } from '../../utils/url'
import { SearchIcon } from '../common/icons'

interface SearchBarProps {
  className?: string
  autoFocus?: boolean
  /** Called after the visitor navigated (closes the mobile search row / menu). */
  onNavigate?: () => void
}

const MIN_CHARS = 2

/** Search box with live suggestions (GET /products/suggest). ARIA combobox: arrows, Enter, Escape. */
export function SearchBar({ className, autoFocus, onNavigate }: SearchBarProps) {
  const id = useId()
  const listId = `${id}-list`
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  // Suggestions together with the query they answer, so a stale or in-flight answer is never shown for newer input.
  const [fetched, setFetched] = useState<{ q: string; list: ProductSuggestion[] }>({ q: '', list: [] })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const debounced = useDebounced(query.trim(), 250)

  useEffect(() => {
    if (debounced.length < MIN_CHARS) return
    const controller = new AbortController()
    catalogApi.suggest(debounced, controller.signal).then(
      (list) => {
        if (controller.signal.aborted) return
        setFetched({ q: debounced, list })
        setActive(-1)
      },
      () => {
        if (!controller.signal.aborted) setFetched({ q: debounced, list: [] })
      },
    )
    return () => controller.abort()
  }, [debounced])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  const trimmed = query.trim()
  const suggestions = fetched.q === trimmed ? fetched.list : []
  const showList = open && trimmed.length >= MIN_CHARS && fetched.q === trimmed
  // Options: every suggestion, then a final "see all results" row.
  const optionCount = suggestions.length + 1

  const go = (to: string) => {
    setOpen(false)
    navigate(to)
    onNavigate?.()
  }
  const goSearch = () => {
    if (trimmed) go(`/shop?q=${encodeURIComponent(trimmed)}`)
  }
  const choose = (index: number) => {
    if (index >= 0 && index < suggestions.length) go(`/product/${suggestions[index].slug}`)
    else goSearch()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => (i + 1) % optionCount)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i <= 0 ? optionCount - 1 : i - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (showList && active >= 0) choose(active)
      else goSearch()
    }
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          goSearch()
        }}
        className="relative"
      >
        <label htmlFor={id} className="sr-only">
          Search products
        </label>
        <input
          id={id}
          type="search"
          value={query}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Search kurtis, sarees, suits..."
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="field-input pr-11"
        />
        <button type="submit" aria-label="Search" className="absolute right-0 top-0 flex h-full w-11 items-center justify-center text-charcoal hover:text-muted">
          <SearchIcon size={18} />
        </button>
      </form>
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[26rem] overflow-y-auto border border-nude bg-brand-white shadow-lg"
        >
          {suggestions.map((s, i) => (
            <li
              key={s.slug}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={active === i}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              onMouseEnter={() => setActive(i)}
              className={cn('flex cursor-pointer items-center gap-3 px-3 py-2', active === i && 'bg-beige')}
            >
              <span className="h-12 w-10 shrink-0 overflow-hidden bg-beige">
                {s.imageUrl ? <img src={mediaUrl(s.imageUrl)} alt="" width={40} height={48} loading="lazy" className="h-full w-full object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-charcoal">{s.name}</span>
                {s.categoryName ? <span className="block text-xs text-muted">{s.categoryName}</span> : null}
              </span>
              <span className="text-sm text-charcoal">{formatMoney(s.price, { compact: true })}</span>
            </li>
          ))}
          <li
            id={`${id}-opt-${suggestions.length}`}
            role="option"
            aria-selected={active === suggestions.length}
            onPointerDown={(e) => e.preventDefault()}
            onClick={goSearch}
            onMouseEnter={() => setActive(suggestions.length)}
            className={cn('cursor-pointer px-3 py-3 text-sm text-charcoal', active === suggestions.length && 'bg-beige')}
          >
            {suggestions.length === 0 ? `No quick matches. Search all products for "${trimmed}"` : `See all results for "${trimmed}"`}
          </li>
        </ul>
      ) : null}
    </div>
  )
}

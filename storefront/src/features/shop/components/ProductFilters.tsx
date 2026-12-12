import { useId, useState, type FormEvent, type ReactNode } from 'react'
import type { CategoryNode, ProductFilterOptions } from '../../../types/catalog'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { activeFilterCount, type ShopState } from '../queryState'

interface ProductFiltersProps {
  state: ShopState
  categories: CategoryNode[]
  options: ProductFilterOptions | null
  /** Receives only the changed fields; the page resets to 1. */
  onChange: (patch: Partial<ShopState>) => void
  onClear: () => void
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 border-b border-nude/60 pb-6">
      <legend className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-charcoal">{title}</legend>
      {children}
    </fieldset>
  )
}

function flatten(nodes: CategoryNode[], depth = 0): { node: CategoryNode; depth: number }[] {
  return nodes.flatMap((n) => [{ node: n, depth }, ...flatten(n.children ?? [], depth + 1)])
}

function PriceRange({ state, options, onChange }: Pick<ProductFiltersProps, 'state' | 'options' | 'onChange'>) {
  const id = useId()
  const [min, setMin] = useState(state.minPrice === null ? '' : String(state.minPrice))
  const [max, setMax] = useState(state.maxPrice === null ? '' : String(state.maxPrice))
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const lo = min.trim() === '' ? null : Number(min)
    const hi = max.trim() === '' ? null : Number(max)
    if ((lo !== null && (!Number.isFinite(lo) || lo < 0)) || (hi !== null && (!Number.isFinite(hi) || hi < 0))) {
      setError('Enter valid amounts')
      return
    }
    if (lo !== null && hi !== null && lo > hi) {
      setError('Minimum cannot be higher than maximum')
      return
    }
    setError(null)
    onChange({ minPrice: lo, maxPrice: hi })
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <label htmlFor={`${id}-min`} className="sr-only">
            Minimum price
          </label>
          <input
            id={`${id}-min`}
            inputMode="numeric"
            placeholder={options?.minPrice !== undefined ? `Min ${Math.floor(options.minPrice)}` : 'Min'}
            value={min}
            onChange={(e) => setMin(e.target.value)}
            aria-invalid={error ? 'true' : undefined}
            className="field-input"
          />
        </div>
        <span aria-hidden="true" className="text-muted">
          -
        </span>
        <div className="flex-1">
          <label htmlFor={`${id}-max`} className="sr-only">
            Maximum price
          </label>
          <input
            id={`${id}-max`}
            inputMode="numeric"
            placeholder={options?.maxPrice !== undefined ? `Max ${Math.ceil(options.maxPrice)}` : 'Max'}
            value={max}
            onChange={(e) => setMax(e.target.value)}
            aria-invalid={error ? 'true' : undefined}
            className="field-input"
          />
        </div>
      </div>
      {options?.minPrice !== undefined && options?.maxPrice !== undefined ? (
        <p className="mt-2 text-xs text-muted">
          {formatMoney(options.minPrice, { compact: true })} to {formatMoney(options.maxPrice, { compact: true })}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-outline mt-3 w-full">
        Apply price
      </button>
    </form>
  )
}

/** Category, price range, size, colour and availability filters. State lives in the URL (see queryState.ts). */
export function ProductFilters({ state, categories, options, onChange, onClear }: ProductFiltersProps) {
  const rows = flatten(categories)
  const active = activeFilterCount(state)
  return (
    <div className="space-y-6" aria-label="Product filters" role="group">
      {rows.length > 0 ? (
        <FilterGroup title="Category">
          <ul className="space-y-2">
            <li>
              <button
                type="button"
                aria-pressed={state.category === ''}
                onClick={() => onChange({ category: '' })}
                className={cn('text-sm hover:underline', state.category === '' ? 'font-medium text-charcoal' : 'text-muted')}
              >
                All products
              </button>
            </li>
            {rows.map(({ node, depth }) => (
              <li key={node.id} style={{ paddingLeft: depth * 14 }}>
                <button
                  type="button"
                  aria-pressed={state.category === node.slug}
                  onClick={() => onChange({ category: node.slug })}
                  className={cn('text-left text-sm hover:underline', state.category === node.slug ? 'font-medium text-charcoal' : 'text-muted')}
                >
                  {node.name} <span className="text-xs text-muted">({node.productCount})</span>
                </button>
              </li>
            ))}
          </ul>
        </FilterGroup>
      ) : null}

      <FilterGroup title="Price">
        {/* Remount when the URL changes the range (e.g. "Clear all") so the inputs show the applied values. */}
        <PriceRange key={`${state.minPrice}-${state.maxPrice}`} state={state} options={options} onChange={onChange} />
      </FilterGroup>

      {options && options.sizes.length > 0 ? (
        <FilterGroup title="Size">
          <div className="flex flex-wrap gap-2">
            {options.sizes.map((s) => (
              <label key={s.id} className="cursor-pointer">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  aria-label={`Size ${s.label}`}
                  checked={state.sizes.includes(s.label)}
                  onChange={() => onChange({ sizes: toggle(state.sizes, s.label) })}
                />
                <span className="flex h-10 min-w-10 items-center justify-center border border-nude px-3 text-sm transition-colors duration-200 hover:border-charcoal peer-checked:border-charcoal peer-checked:bg-charcoal peer-checked:text-brand-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal">
                  {s.label}
                </span>
              </label>
            ))}
          </div>
        </FilterGroup>
      ) : null}

      {options && options.colors.length > 0 ? (
        <FilterGroup title="Colour">
          <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
            {options.colors.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-charcoal">
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={state.colors.includes(c.name)}
                    onChange={() => onChange({ colors: toggle(state.colors, c.name) })}
                  />
                  <span
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 rounded-full border border-nude peer-checked:ring-2 peer-checked:ring-charcoal peer-checked:ring-offset-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal"
                    style={{ backgroundColor: c.hexCode }}
                  />
                  {c.name}
                </label>
              </li>
            ))}
          </ul>
        </FilterGroup>
      ) : null}

      <FilterGroup title="Availability">
        <label className="flex cursor-pointer items-center gap-3 text-sm text-charcoal">
          <input type="checkbox" className="h-4 w-4 accent-charcoal" checked={state.inStock} onChange={(e) => onChange({ inStock: e.target.checked })} />
          In stock only
        </label>
      </FilterGroup>

      {active > 0 ? (
        <button type="button" onClick={onClear} className="text-xs uppercase tracking-[0.18em] text-charcoal underline underline-offset-8 hover:text-muted">
          Clear all filters
        </button>
      ) : null}
    </div>
  )
}

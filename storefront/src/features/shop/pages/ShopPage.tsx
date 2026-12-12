import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { catalogApi } from '../../../api/catalog'
import { Drawer } from '../../../components/common/Drawer'
import { EmptyState, ErrorBanner } from '../../../components/common/feedback'
import { Pagination } from '../../../components/common/Pagination'
import { ProductGrid, ProductGridSkeleton } from '../../../components/common/ProductGrid'
import { Seo } from '../../../components/common/Seo'
import { CloseIcon } from '../../../components/common/icons'
import { useAsync } from '../../../hooks/useAsync'
import type { CategoryNode, ProductSort } from '../../../types/catalog'
import { formatMoney } from '../../../utils/formatMoney'
import { ProductFilters } from '../components/ProductFilters'
import { activeFilterCount, EMPTY_SHOP_STATE, parseShopParams, toProductQuery, toSearchParams, type ShopState } from '../queryState'

const SORT_LABELS: Record<ProductSort | 'relevance', string> = {
  relevance: 'Relevance',
  newest: 'Newest',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  popular: 'Popularity',
}

function findCategory(nodes: CategoryNode[], slug: string): CategoryNode | null {
  for (const n of nodes) {
    if (n.slug === slug) return n
    const child = findCategory(n.children ?? [], slug)
    if (child) return child
  }
  return null
}

interface Chip {
  key: string
  label: string
  remove: Partial<ShopState>
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const state = useMemo(() => parseShopParams(searchParams), [searchParams])
  const [filtersOpen, setFiltersOpen] = useState(false)

  const categoriesReq = useAsync((signal) => catalogApi.categories(signal), [])
  const filtersReq = useAsync((signal) => catalogApi.filters(signal), [])
  const productsReq = useAsync((signal) => catalogApi.products(toProductQuery(state), signal), [searchParams.toString()])

  const categories = categoriesReq.data ?? []
  const category = state.category ? findCategory(categories, state.category) : null

  const update = (patch: Partial<ShopState>, opts: { keepPage?: boolean } = {}) => {
    const next: ShopState = { ...state, ...patch, page: opts.keepPage ? (patch.page ?? state.page) : 1 }
    setSearchParams(toSearchParams(next))
  }
  const clearFilters = () =>
    setSearchParams(toSearchParams({ ...EMPTY_SHOP_STATE, q: state.q, sort: state.sort }))
  const changePage = (page: number) => {
    update({ page }, { keepPage: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const chips: Chip[] = [
    ...(state.category ? [{ key: 'category', label: category?.name ?? state.category, remove: { category: '' } }] : []),
    ...(state.minPrice !== null || state.maxPrice !== null
      ? [
          {
            key: 'price',
            label:
              state.minPrice !== null && state.maxPrice !== null
                ? `${formatMoney(state.minPrice, { compact: true })} - ${formatMoney(state.maxPrice, { compact: true })}`
                : state.minPrice !== null
                  ? `From ${formatMoney(state.minPrice, { compact: true })}`
                  : `Up to ${formatMoney(state.maxPrice, { compact: true })}`,
            remove: { minPrice: null, maxPrice: null },
          },
        ]
      : []),
    ...state.sizes.map((s) => ({ key: `size-${s}`, label: `Size ${s}`, remove: { sizes: state.sizes.filter((x) => x !== s) } })),
    ...state.colors.map((c) => ({ key: `color-${c}`, label: c, remove: { colors: state.colors.filter((x) => x !== c) } })),
    ...(state.inStock ? [{ key: 'stock', label: 'In stock', remove: { inStock: false } }] : []),
  ]

  const title = state.q ? `Results for "${state.q}"` : (category?.name ?? 'All products')
  const result = productsReq.data
  const sortValue: ProductSort | 'relevance' = state.sort ?? (state.q ? 'relevance' : 'newest')
  const seoPath = state.category && !state.q ? `/shop?category=${encodeURIComponent(state.category)}` : '/shop'

  const filters = (
    <ProductFilters state={state} categories={categories} options={filtersReq.data} onChange={(p) => update(p)} onClear={clearFilters} />
  )

  return (
    <div className="container-page py-10 lg:py-14">
      <Seo
        title={state.q ? `Search: ${state.q}` : (category?.name ?? 'Shop')}
        description={category?.description}
        path={seoPath}
        noindex={Boolean(state.q)}
      />

      <header className="mb-8 text-center lg:mb-12">
        <h1 className="font-serif text-4xl text-charcoal lg:text-5xl">{title}</h1>
        {category?.description ? <p className="mx-auto mt-3 max-w-xl text-sm text-muted">{category.description}</p> : null}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-nude/60 py-4">
        <div className="flex items-center gap-4">
          <button type="button" className="btn btn-outline lg:hidden" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
            Filters{activeFilterCount(state) > 0 ? ` (${activeFilterCount(state)})` : ''}
          </button>
          <p className="text-sm text-muted" role="status" aria-live="polite">
            {result ? `${result.totalItems} ${result.totalItems === 1 ? 'piece' : 'pieces'}` : productsReq.loading ? 'Loading...' : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="shop-sort" className="text-xs uppercase tracking-[0.16em] text-charcoal">
            Sort by
          </label>
          <select
            id="shop-sort"
            className="field-input w-auto min-w-44"
            value={sortValue}
            onChange={(e) => {
              const v = e.target.value as ProductSort | 'relevance'
              update({ sort: v === 'relevance' ? null : v })
            }}
          >
            {state.q ? <option value="relevance">{SORT_LABELS.relevance}</option> : null}
            {(['newest', 'price_asc', 'price_desc', 'popular'] as ProductSort[]).map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {chips.length > 0 ? (
        <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Applied filters">
          {chips.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => update(c.remove)}
                aria-label={`Remove filter ${c.label}`}
                className="inline-flex items-center gap-2 border border-nude px-3 py-1.5 text-xs text-charcoal transition-colors hover:border-charcoal"
              >
                {c.label}
                <CloseIcon size={12} />
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={clearFilters} className="px-2 text-xs uppercase tracking-[0.16em] text-charcoal underline underline-offset-4 hover:text-muted">
              Clear all
            </button>
          </li>
        </ul>
      ) : null}

      <div className="mt-10 grid gap-10 lg:grid-cols-[16rem_1fr] lg:gap-14">
        <aside className="hidden lg:block" aria-label="Filters">
          {filters}
        </aside>

        <section aria-label="Products">
          {productsReq.error ? (
            <ErrorBanner message={productsReq.error.message} onRetry={productsReq.reload} />
          ) : !result ? (
            <ProductGridSkeleton count={SHOP_PAGE_PLACEHOLDERS} columns={3} />
          ) : result.items.length === 0 ? (
            <EmptyState
              title="No pieces found"
              message={
                state.q || activeFilterCount(state) > 0
                  ? 'Nothing matches your search and filters. Try removing a filter or searching for something else.'
                  : 'New pieces are on their way. Please check back soon.'
              }
              action={state.q || activeFilterCount(state) > 0 ? { label: 'Clear search and filters', onClick: () => setSearchParams(new URLSearchParams()) } : undefined}
            />
          ) : (
            <div className={productsReq.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={productsReq.loading}>
              <ProductGrid products={result.items} columns={3} />
              <Pagination page={result.page + 1} totalPages={result.totalPages} onChange={changePage} />
            </div>
          )}
        </section>
      </div>

      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" side="left">
        <div className="px-5 py-5">{filters}</div>
        <div className="sticky bottom-0 border-t border-nude bg-brand-white p-4">
          <button type="button" className="btn btn-primary w-full" onClick={() => setFiltersOpen(false)}>
            Show {result ? result.totalItems : ''} pieces
          </button>
        </div>
      </Drawer>
    </div>
  )
}

const SHOP_PAGE_PLACEHOLDERS = 6

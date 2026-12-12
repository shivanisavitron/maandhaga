import clsx from 'clsx'
import { ColorDot } from '../../../components/common/ColorDot'
import type { ProductColor, ProductSize } from '../../../types/catalog'
import { emptyMatrixRow, matrixCombos, type MatrixRowErrors, type MatrixState } from '../validation'

interface Props {
  sizes: ProductSize[]
  colors: ProductColor[]
  value: MatrixState
  onChange: (next: MatrixState) => void
  /** `sizeId-colorId` keys that already exist on the product (greyed out, not selectable). */
  existing?: ReadonlySet<string>
  errors?: Record<string, MatrixRowErrors>
}

const chip = 'inline-flex h-9 items-center gap-2 rounded-sm border px-3 text-sm transition-colors duration-150'
const cellInput = 'h-9 w-full min-w-20 rounded-sm border bg-brand-white px-2 text-sm text-charcoal hover:border-charcoal/40 focus:border-charcoal'

function toggle(list: number[], id: number): number[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

/** Pick sizes and colours, then fill SKU / price override / stock for every combination. */
export function VariantMatrix({ sizes, colors, value, onChange, existing, errors = {} }: Props) {
  const combos = matrixCombos(value, sizes, colors, existing)

  function setRow(key: string, field: 'sku' | 'priceOverride' | 'stock', text: string) {
    onChange({ ...value, rows: { ...value.rows, [key]: { ...(value.rows[key] ?? emptyMatrixRow), [field]: text } } })
  }

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Sizes</legend>
        {sizes.length === 0 ? (
          <p className="text-sm text-muted">No sizes exist yet. Add some under Sizes &amp; colours.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const on = value.sizeIds.includes(s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...value, sizeIds: toggle(value.sizeIds, s.id) })}
                  className={clsx(chip, on ? 'border-charcoal bg-charcoal text-brand-white' : 'border-nude bg-brand-white text-charcoal hover:bg-beige')}
                >
                  {s.label}
                </button>
              )
            })}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Colours</legend>
        {colors.length === 0 ? (
          <p className="text-sm text-muted">No colours exist yet. Add some under Sizes &amp; colours.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => {
              const on = value.colorIds.includes(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...value, colorIds: toggle(value.colorIds, c.id) })}
                  className={clsx(chip, on ? 'border-charcoal bg-beige text-charcoal ring-1 ring-charcoal' : 'border-nude bg-brand-white text-charcoal hover:bg-beige')}
                >
                  <ColorDot hex={c.hexCode} />
                  {c.name}
                </button>
              )
            })}
          </div>
        )}
      </fieldset>

      {combos.length > 0 ? (
        <div className="overflow-x-auto rounded-sm border border-nude/50">
          <table className="w-full min-w-[34rem] border-collapse text-sm">
            <caption className="sr-only">Variants to create</caption>
            <thead>
              <tr className="border-b border-nude/50 bg-beige/40 text-left text-xs uppercase tracking-wider text-muted">
                <th scope="col" className="px-3 py-2 font-medium">
                  Variant
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  SKU
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Price override
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Initial stock
                </th>
              </tr>
            </thead>
            <tbody>
              {combos.map((c) => {
                const row = value.rows[c.key] ?? emptyMatrixRow
                const e = errors[c.key] ?? {}
                const name = `${c.sizeLabel} ${c.colorName}`
                return (
                  <tr key={c.key} className="border-b border-nude/30 align-top last:border-b-0">
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-charcoal">
                        <ColorDot hex={c.colorHex} />
                        {c.sizeLabel} / {c.colorName}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`SKU for ${name}`}
                        aria-invalid={e.sku ? true : undefined}
                        placeholder="Automatic"
                        value={row.sku}
                        onChange={(ev) => setRow(c.key, 'sku', ev.target.value)}
                        className={clsx(cellInput, e.sku ? 'border-danger' : 'border-nude')}
                      />
                      {e.sku ? <p className="mt-1 text-xs text-danger">{e.sku}</p> : null}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`Price override for ${name}`}
                        aria-invalid={e.priceOverride ? true : undefined}
                        inputMode="decimal"
                        placeholder="Same as sale price"
                        value={row.priceOverride}
                        onChange={(ev) => setRow(c.key, 'priceOverride', ev.target.value)}
                        className={clsx(cellInput, e.priceOverride ? 'border-danger' : 'border-nude')}
                      />
                      {e.priceOverride ? <p className="mt-1 text-xs text-danger">{e.priceOverride}</p> : null}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`Initial stock for ${name}`}
                        aria-invalid={e.stock ? true : undefined}
                        inputMode="numeric"
                        value={row.stock}
                        onChange={(ev) => setRow(c.key, 'stock', ev.target.value)}
                        className={clsx(cellInput, 'max-w-28', e.stock ? 'border-danger' : 'border-nude')}
                      />
                      {e.stock ? <p className="mt-1 text-xs text-danger">{e.stock}</p> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted">Select at least one size and one colour to set up variants.</p>
      )}
    </div>
  )
}

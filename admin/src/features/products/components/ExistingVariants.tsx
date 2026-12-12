import clsx from 'clsx'
import { useState } from 'react'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { ColorDot } from '../../../components/common/ColorDot'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button } from '../../../components/common/ui'
import type { AdminProduct, ProductVariant } from '../../../types/catalog'
import { parseDecimal } from '../../../utils/format'
import { productsApi } from '../api'
import { validateDraft, type RowDraft } from '../validation'

function toDraft(v: ProductVariant): RowDraft {
  return {
    sku: v.sku,
    priceOverride: v.priceOverride !== undefined ? String(v.priceOverride) : '',
    lowStockThreshold: v.lowStockThreshold !== undefined ? String(v.lowStockThreshold) : '',
    active: v.active,
  }
}

function isDirty(v: ProductVariant, d: RowDraft): boolean {
  const o = toDraft(v)
  return o.sku !== d.sku.trim() || o.priceOverride !== d.priceOverride.trim() || o.lowStockThreshold !== d.lowStockThreshold.trim() || o.active !== d.active
}

const input = 'h-9 w-full rounded-sm border bg-brand-white px-2 text-sm text-charcoal hover:border-charcoal/40 focus:border-charcoal'

function VariantRow({ product, variant, onProductChange }: { product: AdminProduct; variant: ProductVariant; onProductChange: (p: AdminProduct) => void }) {
  const toast = useToast()
  const [draft, setDraft] = useState<RowDraft>(() => toDraft(variant))
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const errors = validateDraft(draft, product.mrp)
  const hasErrors = Boolean(errors.sku || errors.priceOverride || errors.lowStockThreshold)
  const dirty = isDirty(variant, draft)
  const name = `${variant.sizeLabel} ${variant.colorName}`

  async function save() {
    if (hasErrors) return
    setBusy(true)
    setServerError(null)
    try {
      const updated = await productsApi.updateVariant(product.id, variant.id, {
        sku: draft.sku.trim(),
        priceOverride: draft.priceOverride.trim() === '' ? null : parseDecimal(draft.priceOverride),
        active: draft.active,
        lowStockThreshold: draft.lowStockThreshold.trim() === '' ? null : Number(draft.lowStockThreshold.trim()),
      })
      onProductChange(updated)
      const fresh = updated.variants.find((v) => v.id === variant.id)
      if (fresh) setDraft(toDraft(fresh))
      toast.success(`Variant ${name} saved.`)
    } catch (e) {
      setServerError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <tr className={clsx('border-b border-nude/30 align-top last:border-b-0', !draft.active && 'bg-beige/30')}>
      <td className="px-3 py-2.5">
        <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-charcoal">
          <ColorDot hex={variant.colorHex} />
          {variant.sizeLabel} / {variant.colorName}
        </span>
        {!variant.active ? (
          <div className="mt-1">
            <StatusBadge status="INACTIVE" label="Inactive" />
          </div>
        ) : null}
      </td>
      <td className="px-3 py-2">
        <input
          aria-label={`SKU for ${name}`}
          value={draft.sku}
          onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
          aria-invalid={errors.sku ? true : undefined}
          className={clsx(input, 'min-w-44', errors.sku ? 'border-danger' : 'border-nude')}
        />
        {errors.sku ? <p className="mt-1 text-xs text-danger">{errors.sku}</p> : null}
      </td>
      <td className="px-3 py-2">
        <input
          aria-label={`Price override for ${name}`}
          inputMode="decimal"
          placeholder="None"
          value={draft.priceOverride}
          onChange={(e) => setDraft({ ...draft, priceOverride: e.target.value })}
          aria-invalid={errors.priceOverride ? true : undefined}
          className={clsx(input, 'min-w-24', errors.priceOverride ? 'border-danger' : 'border-nude')}
        />
        {errors.priceOverride ? <p className="mt-1 text-xs text-danger">{errors.priceOverride}</p> : null}
      </td>
      <td className="px-3 py-2">
        <input
          aria-label={`Low stock alert for ${name}`}
          inputMode="numeric"
          placeholder="Default"
          value={draft.lowStockThreshold}
          onChange={(e) => setDraft({ ...draft, lowStockThreshold: e.target.value })}
          aria-invalid={errors.lowStockThreshold ? true : undefined}
          className={clsx(input, 'w-24', errors.lowStockThreshold ? 'border-danger' : 'border-nude')}
        />
        {errors.lowStockThreshold ? <p className="mt-1 text-xs text-danger">{errors.lowStockThreshold}</p> : null}
      </td>
      <td className="px-3 py-2.5 text-charcoal tabular-nums">
        <span title={`${variant.reserved} reserved`}>{variant.available}</span>
        <span className="text-xs text-muted"> / {variant.onHand}</span>
      </td>
      <td className="px-3 py-2.5">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-charcoal" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
          <span>
            Active<span className="sr-only"> {name}</span>
          </span>
        </label>
      </td>
      <td className="px-3 py-2 text-right">
        <Button size="sm" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty || hasErrors} loading={busy} onClick={save} aria-label={`Save variant ${name}`}>
          Save
        </Button>
        {serverError ? (
          <p role="alert" className="mt-1 max-w-48 text-right text-xs text-danger">
            {serverError}
          </p>
        ) : null}
      </td>
    </tr>
  )
}

/** Editable table of the product's existing variants. Each row saves on its own; stock is changed on the Inventory page. */
export function ExistingVariants({ product, onProductChange }: { product: AdminProduct; onProductChange: (p: AdminProduct) => void }) {
  if (product.variants.length === 0) {
    return <p className="text-sm text-muted">This product has no variants yet. Add sizes and colours below. A product needs at least one active variant to go live.</p>
  }
  return (
    <div className="overflow-x-auto rounded-sm border border-nude/50">
      <table className="w-full min-w-[46rem] border-collapse text-sm">
        <caption className="sr-only">Variants of {product.name}</caption>
        <thead>
          <tr className="border-b border-nude/50 bg-beige/40 text-left text-xs uppercase tracking-wider text-muted">
            {['Variant', 'SKU', 'Price override', 'Low stock alert', 'Available / on hand', 'Status', ''].map((h, i) => (
              <th key={i} scope="col" className="px-3 py-2 font-medium">
                {h || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {product.variants.map((v) => (
            // Re-key on the server state so a successful save re-seeds the draft.
            <VariantRow key={`${v.id}:${v.sku}:${v.priceOverride ?? ''}:${v.active}:${v.lowStockThreshold ?? ''}`} product={product} variant={v} onProductChange={onProductChange} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

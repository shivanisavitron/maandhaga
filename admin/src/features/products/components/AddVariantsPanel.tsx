import { useMemo, useState } from 'react'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { Button, ErrorBanner } from '../../../components/common/ui'
import type { AdminProduct, ProductColor, ProductSize } from '../../../types/catalog'
import { productsApi } from '../api'
import { emptyMatrix, matrixCombos, toVariantInputs, validateMatrix, variantKey, type MatrixRowErrors, type MatrixState } from '../validation'
import { VariantMatrix } from './VariantMatrix'

/** Adds new size x colour variants to an existing product (one request per variant; existing pairs are skipped). */
export function AddVariantsPanel({ product, sizes, colors, onProductChange }: { product: AdminProduct; sizes: ProductSize[]; colors: ProductColor[]; onProductChange: (p: AdminProduct) => void }) {
  const toast = useToast()
  const [matrix, setMatrix] = useState<MatrixState>(emptyMatrix)
  const [errors, setErrors] = useState<Record<string, MatrixRowErrors>>({})
  const [failures, setFailures] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const existing = useMemo(() => new Set(product.variants.map((v) => variantKey(v.sizeId, v.colorId))), [product.variants])
  const combos = matrixCombos(matrix, sizes, colors, existing)

  async function add() {
    const found = validateMatrix(combos, matrix.rows, product.mrp)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailures([])
    const inputs = toVariantInputs(combos, matrix.rows)
    const failed: string[] = []
    let latest: AdminProduct | null = null
    for (let i = 0; i < inputs.length; i++) {
      try {
        latest = await productsApi.addVariant(product.id, inputs[i])
      } catch (e) {
        failed.push(`${combos[i].sizeLabel} / ${combos[i].colorName}: ${errorMessage(e)}`)
      }
    }
    if (latest) {
      onProductChange(latest)
      toast.success(inputs.length - failed.length === 1 ? 'Variant added.' : `${inputs.length - failed.length} variants added.`)
    }
    setFailures(failed)
    // Keep only the combinations that failed selected so they can be corrected and retried.
    if (failed.length === 0) setMatrix(emptyMatrix)
    setBusy(false)
  }

  return (
    <div className="space-y-4">
      {failures.length > 0 ? <ErrorBanner message={`Some variants were not added. ${failures.join(' · ')}`} /> : null}
      <VariantMatrix sizes={sizes} colors={colors} value={matrix} onChange={setMatrix} existing={existing} errors={errors} />
      <Button icon="plus" disabled={combos.length === 0} loading={busy} onClick={add}>
        {combos.length === 0 ? 'Add variants' : `Add ${combos.length} variant${combos.length === 1 ? '' : 's'}`}
      </Button>
    </div>
  )
}

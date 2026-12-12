import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { errorCode } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { Button, ButtonLink, Card, ErrorBanner } from '../../../components/common/ui'
import type { AdminProduct, Category, ProductColor, ProductSize } from '../../../types/catalog'
import { applyServerErrors, blankToNull } from '../../../utils/forms'
import { discountPercent, formatMoney, parseDecimal } from '../../../utils/format'
import { toCategoryRows } from '../../categories/tree'
import { productsApi } from '../api'
import { uploadStagedImages } from '../staged'
import {
  emptyMatrix,
  emptyProductForm,
  matrixCombos,
  productSchema,
  toFormValues,
  toProductInput,
  toVariantInputs,
  validateMatrix,
  type MatrixRowErrors,
  type MatrixState,
  type ProductFormValues,
  type StagedImage,
} from '../validation'
import { AddVariantsPanel } from './AddVariantsPanel'
import { ExistingVariants } from './ExistingVariants'
import { ProductImagesEditor } from './ProductImagesEditor'
import { StagedImagesEditor } from './StagedImagesEditor'
import { VariantMatrix } from './VariantMatrix'

const FIELDS = ['name', 'slug', 'skuBase', 'description', 'fabric', 'careInstructions', 'categoryId', 'mrp', 'salePrice', 'status'] as const
const CODE_FIELDS = { SLUG_TAKEN: 'slug', SKU_TAKEN: 'skuBase', INVALID_PRICE: 'salePrice', CATEGORY_NOT_FOUND: 'categoryId', PRODUCT_NEEDS_VARIANT: 'status' }

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-serif text-2xl text-charcoal">{title}</h2>
      {description ? <p className="mb-4 mt-0.5 text-sm text-muted">{description}</p> : <div className="mb-4" />}
      {children}
    </Card>
  )
}

interface Props {
  /** Present when editing; absent when creating. */
  product?: AdminProduct
  categories: Category[]
  sizes: ProductSize[]
  colors: ProductColor[]
  onProductChange?: (p: AdminProduct) => void
  /** Reload the product from the server (used after a stale-edit conflict). */
  onReload?: () => void
}

export function ProductForm({ product, categories, sizes, colors, onProductChange, onReload }: Props) {
  const navigate = useNavigate()
  const toast = useToast()
  const editing = Boolean(product)
  const [formError, setFormError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const [matrix, setMatrix] = useState<MatrixState>(emptyMatrix)
  const [matrixErrors, setMatrixErrors] = useState<Record<string, MatrixRowErrors>>({})
  const [staged, setStaged] = useState<StagedImage[]>([])

  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProductFormValues>({ resolver: zodResolver(productSchema), defaultValues: product ? toFormValues(product) : emptyProductForm })

  const mrpText = watch('mrp')
  const saleText = watch('salePrice')
  const mrp = parseDecimal(mrpText)
  const sale = parseDecimal(saleText)
  const pct = discountPercent(mrp, sale)

  const categoryRows = useMemo(() => toCategoryRows(categories), [categories])
  const sortedSizes = useMemo(() => [...sizes].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)), [sizes])
  const sortedColors = useMemo(() => [...colors].sort((a, b) => a.name.localeCompare(b.name)), [colors])
  const stagedColors = matrix.colorIds.length > 0 ? sortedColors.filter((c) => matrix.colorIds.includes(c.id)) : sortedColors

  async function onSubmit(values: ProductFormValues) {
    setFormError(null)
    setStale(false)
    try {
      if (product) {
        const updated = await productsApi.update(product.id, { ...toProductInput(values), version: product.version })
        onProductChange?.(updated)
        reset(toFormValues(updated))
        toast.success('Product saved.')
        return
      }

      const combos = matrixCombos(matrix, sortedSizes, sortedColors)
      const rowErrors = validateMatrix(combos, matrix.rows, parseDecimal(values.mrp))
      setMatrixErrors(rowErrors)
      if (Object.keys(rowErrors).length > 0) {
        setFormError('Fix the highlighted variant fields and try again.')
        return
      }
      if (values.status === 'ACTIVE' && combos.length === 0) {
        setError('status', { type: 'validate', message: 'Add at least one variant before making the product active.' })
        return
      }
      const created = await productsApi.create({ ...toProductInput(values), skuBase: blankToNull(values.skuBase), variants: toVariantInputs(combos, matrix.rows) })
      if (staged.length > 0) {
        const result = await uploadStagedImages(created.id, staged)
        if (result.errors.length > 0) {
          toast.error(`Product created, but ${result.errors.length} image(s) could not be saved: ${result.errors.join(' · ')}`)
        } else {
          toast.success('Product created.')
        }
      } else {
        toast.success('Product created.')
      }
      navigate(`/products/${created.id}`, { replace: true })
    } catch (e) {
      if (errorCode(e) === 'STALE_PRODUCT') {
        setStale(true)
        return
      }
      setFormError(applyServerErrors(e, setError, FIELDS, CODE_FIELDS))
    }
  }

  return (
    <div className="space-y-6 pb-4">
      {stale ? (
        <ErrorBanner message="Someone else changed this product while you were editing. Reload to get the latest version, then apply your changes again." onRetry={onReload} retryLabel="Reload product" />
      ) : null}
      {formError ? <ErrorBanner message={formError} /> : null}

      <form id="product-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <Section title="Details">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="Product name" required className="md:col-span-2" error={errors.name?.message} {...register('name')} />
            <SelectField label="Category" required error={errors.categoryId?.message} {...register('categoryId')}>
              <option value="">Choose a category</option>
              {categoryRows.map((c) => (
                <option key={c.id} value={c.id}>
                  {`${'– '.repeat(c.depth)}${c.name}${c.active ? '' : ' (inactive)'}`}
                </option>
              ))}
            </SelectField>
            <TextField label="Fabric" error={errors.fabric?.message} {...register('fabric')} />
            <TextAreaField label="Description" rows={5} className="md:col-span-2" error={errors.description?.message} {...register('description')} />
            <TextAreaField label="Care instructions" rows={3} className="md:col-span-2" error={errors.careInstructions?.message} {...register('careInstructions')} />
          </div>
        </Section>

        <Section title="Pricing">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="MRP (₹)" required inputMode="decimal" error={errors.mrp?.message} {...register('mrp')} />
            <TextField label="Sale price (₹)" required inputMode="decimal" error={errors.salePrice?.message} {...register('salePrice')} />
          </div>
          <p aria-live="polite" className="mt-3 text-sm text-muted">
            {pct > 0 ? (
              <>
                Discount: <strong className="font-medium text-charcoal">{pct}%</strong> off, customers save {formatMoney(mrp - sale)}.
              </>
            ) : (
              'The discount is calculated from the MRP and the sale price.'
            )}
          </p>
        </Section>

        <Section title="Visibility and listing">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectField label="Status" error={errors.status?.message} hint="Only active products appear in the shop. Active needs at least one active variant." {...register('status')}>
              <option value="DRAFT">Draft</option>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </SelectField>
            <div className="space-y-3 md:pt-6">
              <CheckboxField label="Featured" hint="Highlighted in the shop." {...register('featured')} />
              <CheckboxField label="Festive" hint="Shown in the festive edit." {...register('festive')} />
              <CheckboxField label="New arrival" {...register('newArrival')} />
            </div>
            <details className="md:col-span-2">
              <summary className="cursor-pointer text-sm text-muted hover:text-charcoal">Advanced: page address and SKU</summary>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <TextField label="Slug" hint="Leave blank to generate it from the name." error={errors.slug?.message} {...register('slug')} />
                <TextField
                  label="SKU base"
                  hint={editing ? 'The SKU base cannot be changed after creation.' : 'Leave blank to generate one. 3 to 40 letters, digits or dashes.'}
                  disabled={editing}
                  error={errors.skuBase?.message}
                  {...register('skuBase')}
                />
              </div>
            </details>
          </div>
        </Section>
      </form>

      {product ? (
        <>
          <Section title="Variants" description="Edit sizes and colours that already exist. Each row is saved on its own. Stock is changed on the Inventory page.">
            <ExistingVariants product={product} onProductChange={(p) => onProductChange?.(p)} />
            <div role="region" aria-labelledby="add-variants-heading" className="mt-8">
              <h3 id="add-variants-heading" className="mb-3 font-serif text-xl text-charcoal">
                Add variants
              </h3>
              <AddVariantsPanel product={product} sizes={sortedSizes} colors={sortedColors} onProductChange={(p) => onProductChange?.(p)} />
            </div>
          </Section>
          <Section title="Images" description="Changes here are saved immediately.">
            <ProductImagesEditor product={product} colors={sortedColors} onProductChange={(p) => onProductChange?.(p)} />
          </Section>
        </>
      ) : (
        <>
          <Section title="Variants" description="Choose the sizes and colours this product comes in, then set the stock for each combination.">
            <VariantMatrix sizes={sortedSizes} colors={sortedColors} value={matrix} onChange={setMatrix} errors={matrixErrors} />
          </Section>
          <Section title="Images">
            <StagedImagesEditor value={staged} onChange={setStaged} colors={stagedColors} />
          </Section>
        </>
      )}

      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-nude/50 bg-brand-white/95 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <p className="hidden text-sm text-muted sm:block">{editing ? (isDirty ? 'You have unsaved changes to the details above.' : 'Details are up to date.') : 'The product is created as you set its status.'}</p>
        <div className="ml-auto flex gap-2">
          <ButtonLink to="/products" variant="secondary">
            {editing ? 'Back to products' : 'Cancel'}
          </ButtonLink>
          <Button type="submit" form="product-form" loading={isSubmitting} disabled={editing && !isDirty}>
            {editing ? 'Save changes' : 'Create product'}
          </Button>
        </div>
      </div>
    </div>
  )
}

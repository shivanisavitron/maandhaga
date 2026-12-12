import { z } from 'zod'
import type { AdminProduct, MediaAsset, ProductColor, ProductInput, ProductSize, VariantInput } from '../../types/catalog'
import { blankToNull, isPositiveMoney } from '../../utils/forms'
import { parseDecimal } from '../../utils/format'

export const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const

export const productSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(200, 'At most 200 characters'),
    slug: z.string().trim().max(220, 'At most 220 characters'),
    skuBase: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[A-Za-z0-9-]{3,40}$/.test(v), 'Use 3 to 40 letters, digits or dashes'),
    categoryId: z.string().min(1, 'Choose a category'),
    description: z.string().max(20000, 'Too long'),
    fabric: z.string().trim().max(120, 'At most 120 characters'),
    careInstructions: z.string().max(10000, 'Too long'),
    mrp: z.string().refine(isPositiveMoney, 'Enter an amount above 0 (up to 2 decimals)'),
    salePrice: z.string().refine(isPositiveMoney, 'Enter an amount above 0 (up to 2 decimals)'),
    status: z.enum(PRODUCT_STATUSES),
    featured: z.boolean(),
    festive: z.boolean(),
    newArrival: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (isPositiveMoney(v.mrp) && isPositiveMoney(v.salePrice) && parseDecimal(v.salePrice) > parseDecimal(v.mrp)) {
      ctx.addIssue({ code: 'custom', path: ['salePrice'], message: 'Sale price cannot be higher than the MRP' })
    }
  })

export type ProductFormValues = z.infer<typeof productSchema>

export const emptyProductForm: ProductFormValues = {
  name: '',
  slug: '',
  skuBase: '',
  categoryId: '',
  description: '',
  fabric: '',
  careInstructions: '',
  mrp: '',
  salePrice: '',
  status: 'DRAFT',
  featured: false,
  festive: false,
  newArrival: false,
}

export function toFormValues(p: AdminProduct): ProductFormValues {
  return {
    name: p.name,
    slug: p.slug,
    skuBase: p.skuBase,
    categoryId: String(p.categoryId),
    description: p.description ?? '',
    fabric: p.fabric ?? '',
    careInstructions: p.careInstructions ?? '',
    mrp: String(p.mrp),
    salePrice: String(p.salePrice),
    status: p.status,
    featured: p.featured,
    festive: p.festive,
    newArrival: p.newArrival,
  }
}

export function toProductInput(v: ProductFormValues): ProductInput {
  return {
    name: v.name.trim(),
    slug: blankToNull(v.slug),
    description: blankToNull(v.description),
    fabric: blankToNull(v.fabric),
    careInstructions: blankToNull(v.careInstructions),
    categoryId: Number(v.categoryId),
    mrp: parseDecimal(v.mrp),
    salePrice: parseDecimal(v.salePrice),
    status: v.status,
    // Always sent: the API turns omitted booleans into false.
    featured: v.featured,
    festive: v.festive,
    newArrival: v.newArrival,
  }
}

/* ---------- Variant matrix (sizes x colours) ---------- */

export interface MatrixRow {
  sku: string
  priceOverride: string
  stock: string
}

export interface MatrixState {
  sizeIds: number[]
  colorIds: number[]
  rows: Record<string, MatrixRow>
}

export interface MatrixCombo {
  key: string
  sizeId: number
  colorId: number
  sizeLabel: string
  colorName: string
  colorHex: string
}

export interface MatrixRowErrors {
  sku?: string
  priceOverride?: string
  stock?: string
}

export const emptyMatrix: MatrixState = { sizeIds: [], colorIds: [], rows: {} }
export const emptyMatrixRow: MatrixRow = { sku: '', priceOverride: '', stock: '0' }

export const variantKey = (sizeId: number, colorId: number) => `${sizeId}-${colorId}`

/** Selected size x colour pairs in display order (size order, then colour name), skipping variants that already exist. */
export function matrixCombos(state: MatrixState, sizes: ProductSize[], colors: ProductColor[], existing: ReadonlySet<string> = new Set()): MatrixCombo[] {
  const orderedSizes = [...sizes].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)).filter((s) => state.sizeIds.includes(s.id))
  const orderedColors = [...colors].sort((a, b) => a.name.localeCompare(b.name)).filter((c) => state.colorIds.includes(c.id))
  const out: MatrixCombo[] = []
  for (const s of orderedSizes) {
    for (const c of orderedColors) {
      const key = variantKey(s.id, c.id)
      if (existing.has(key)) continue
      out.push({ key, sizeId: s.id, colorId: c.id, sizeLabel: s.label, colorName: c.name, colorHex: c.hexCode })
    }
  }
  return out
}

/** Row-level validation. `mrp` is NaN when the MRP field is not valid yet (then the price override is only checked for > 0). */
export function validateMatrix(combos: MatrixCombo[], rows: Record<string, MatrixRow>, mrp: number): Record<string, MatrixRowErrors> {
  const errors: Record<string, MatrixRowErrors> = {}
  for (const combo of combos) {
    const row = rows[combo.key] ?? emptyMatrixRow
    const e: MatrixRowErrors = {}
    if (row.sku.trim().length > 60) e.sku = 'At most 60 characters'
    if (row.priceOverride.trim() !== '') {
      if (!isPositiveMoney(row.priceOverride)) e.priceOverride = 'Enter an amount above 0'
      else if (Number.isFinite(mrp) && parseDecimal(row.priceOverride) > mrp) e.priceOverride = 'Cannot be higher than the MRP'
    }
    const stock = row.stock.trim()
    if (stock !== '' && !/^\d+$/.test(stock)) e.stock = 'Whole number, 0 or more'
    if (e.sku || e.priceOverride || e.stock) errors[combo.key] = e
  }
  return errors
}

export function toVariantInputs(combos: MatrixCombo[], rows: Record<string, MatrixRow>): VariantInput[] {
  return combos.map((c) => {
    const row = rows[c.key] ?? emptyMatrixRow
    return {
      sizeId: c.sizeId,
      colorId: c.colorId,
      sku: blankToNull(row.sku),
      priceOverride: row.priceOverride.trim() === '' ? null : parseDecimal(row.priceOverride),
      active: true,
      initialStock: row.stock.trim() === '' ? 0 : Number(row.stock.trim()),
    }
  })
}

/* ---------- Images staged before the product exists ---------- */

export interface StagedImage {
  id: string
  kind: 'file' | 'asset'
  file?: File
  asset?: MediaAsset
  previewUrl: string
  name: string
  /** '' = applies to every colour. */
  colorId: string
  altText: string
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/* ---------- Editing an existing variant ---------- */

export interface RowDraft {
  sku: string
  priceOverride: string
  lowStockThreshold: string
  active: boolean
}

export function validateDraft(d: RowDraft, mrp: number): { sku?: string; priceOverride?: string; lowStockThreshold?: string } {
  const e: { sku?: string; priceOverride?: string; lowStockThreshold?: string } = {}
  if (d.sku.trim() === '') e.sku = 'SKU is required'
  else if (d.sku.trim().length > 60) e.sku = 'At most 60 characters'
  if (d.priceOverride.trim() !== '') {
    if (!isPositiveMoney(d.priceOverride)) e.priceOverride = 'Enter an amount above 0'
    else if (parseDecimal(d.priceOverride) > mrp) e.priceOverride = 'Cannot be higher than the MRP'
  }
  if (d.lowStockThreshold.trim() !== '' && !/^\d+$/.test(d.lowStockThreshold.trim())) e.lowStockThreshold = 'Whole number, 0 or more'
  return e
}

import type { ProductColor, ProductSize } from '../../types/catalog'
import {
  emptyProductForm,
  matrixCombos,
  moveItem,
  productSchema,
  toProductInput,
  toVariantInputs,
  validateDraft,
  validateMatrix,
  variantKey,
  type MatrixState,
} from './validation'

const sizes: ProductSize[] = [
  { id: 2, label: 'L', sortOrder: 20 },
  { id: 1, label: 'M', sortOrder: 10 },
]
const colors: ProductColor[] = [
  { id: 20, name: 'Red', hexCode: '#C0392B' },
  { id: 10, name: 'Blue', hexCode: '#0000FF' },
]

const valid = { ...emptyProductForm, name: 'Aurora Kurti', categoryId: '1', mrp: '2000', salePrice: '1500' }

describe('productSchema', () => {
  it('accepts a complete product', () => {
    expect(productSchema.safeParse(valid).success).toBe(true)
  })
  it('requires name, category and prices', () => {
    const r = productSchema.safeParse(emptyProductForm)
    expect(r.success).toBe(false)
    const fields = r.success ? [] : r.error.issues.map((i) => i.path[0])
    expect(fields).toEqual(expect.arrayContaining(['name', 'categoryId', 'mrp', 'salePrice']))
  })
  it('rejects a sale price above the MRP', () => {
    const r = productSchema.safeParse({ ...valid, salePrice: '2500' })
    expect(r.success).toBe(false)
    expect(r.success ? '' : r.error.issues[0].message).toMatch(/higher than the MRP/)
  })
  it('validates the SKU base format', () => {
    expect(productSchema.safeParse({ ...valid, skuBase: 'ab' }).success).toBe(false)
    expect(productSchema.safeParse({ ...valid, skuBase: 'MD-AUR-01' }).success).toBe(true)
  })
})

describe('toProductInput', () => {
  it('parses numbers, nulls blanks and always sends the three flags', () => {
    expect(toProductInput({ ...valid, mrp: '1,999.50', fabric: ' ', featured: true })).toEqual({
      name: 'Aurora Kurti',
      slug: null,
      description: null,
      fabric: null,
      careInstructions: null,
      categoryId: 1,
      mrp: 1999.5,
      salePrice: 1500,
      status: 'DRAFT',
      featured: true,
      festive: false,
      newArrival: false,
    })
  })
})

describe('variant matrix', () => {
  const state: MatrixState = { sizeIds: [1, 2], colorIds: [10, 20], rows: {} }

  it('builds size x colour combinations in size order, then colour name', () => {
    expect(matrixCombos(state, sizes, colors).map((c) => `${c.sizeLabel}/${c.colorName}`)).toEqual(['M/Blue', 'M/Red', 'L/Blue', 'L/Red'])
  })
  it('skips variants that already exist', () => {
    const combos = matrixCombos(state, sizes, colors, new Set([variantKey(1, 10)]))
    expect(combos).toHaveLength(3)
    expect(combos.some((c) => c.key === '1-10')).toBe(false)
  })
  it('validates price override against the MRP and stock as a whole number', () => {
    const combos = matrixCombos({ sizeIds: [1], colorIds: [10], rows: {} }, sizes, colors)
    const rows = { '1-10': { sku: '', priceOverride: '2500', stock: '-1' } }
    expect(validateMatrix(combos, rows, 2000)['1-10']).toEqual({ priceOverride: 'Cannot be higher than the MRP', stock: 'Whole number, 0 or more' })
    expect(validateMatrix(combos, { '1-10': { sku: '', priceOverride: '', stock: '12' } }, 2000)).toEqual({})
  })
  it('converts rows to API variant inputs', () => {
    const combos = matrixCombos({ sizeIds: [1], colorIds: [10], rows: {} }, sizes, colors)
    expect(toVariantInputs(combos, { '1-10': { sku: ' MD-X ', priceOverride: '999', stock: '7' } })).toEqual([
      { sizeId: 1, colorId: 10, sku: 'MD-X', priceOverride: 999, active: true, initialStock: 7 },
    ])
    expect(toVariantInputs(combos, {})[0]).toMatchObject({ sku: null, priceOverride: null, initialStock: 0 })
  })
})

describe('validateDraft (existing variant)', () => {
  it('requires a SKU and a price override no higher than the MRP', () => {
    expect(validateDraft({ sku: '', priceOverride: '', lowStockThreshold: '', active: true }, 2000).sku).toBeDefined()
    expect(validateDraft({ sku: 'A', priceOverride: '2500', lowStockThreshold: '', active: true }, 2000).priceOverride).toBeDefined()
    expect(validateDraft({ sku: 'A', priceOverride: '', lowStockThreshold: 'x', active: true }, 2000).lowStockThreshold).toBeDefined()
    expect(validateDraft({ sku: 'A', priceOverride: '900', lowStockThreshold: '3', active: true }, 2000)).toEqual({})
  })
})

describe('moveItem', () => {
  it('moves within bounds and ignores out-of-range moves', () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
    expect(moveItem([1, 2, 3], 2, 3)).toEqual([1, 2, 3])
  })
})

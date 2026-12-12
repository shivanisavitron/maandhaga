import { productDetail, variant } from '../../test/fixtures'
import { colorAvailable, defaultSelection, findVariant, galleryImages, sizeChoices, stockLabel, validateSelection } from './selection'

describe('product selection', () => {
  const product = productDetail()

  it('does not preselect anything when there are several sizes and colours', () => {
    expect(defaultSelection(product)).toEqual({ size: null, colorId: null })
  })

  it('preselects a single size (FREE) and a single colour', () => {
    const single = productDetail({
      sizes: [{ id: 9, label: 'FREE', inStock: true }],
      colors: [{ id: 10, name: 'Mustard', hexCode: '#D4A017', inStock: true }],
      variants: [variant(1, 'FREE', 10, 'Mustard')],
    })
    expect(defaultSelection(single)).toEqual({ size: 'FREE', colorId: 10 })
  })

  it('resolves the variant from size and colour', () => {
    expect(findVariant(product, 'M', 15)?.id).toBe(57)
    expect(findVariant(product, 'L', 10)?.id).toBe(56)
    expect(findVariant(product, null, 10)).toBeUndefined()
    expect(findVariant(product, 'M', null)).toBeUndefined() // colour is required when the product has colours
  })

  it('marks a size unavailable only for colours where it is out of stock', () => {
    expect(sizeChoices(product, null).map((s) => s.available)).toEqual([true, true])
    expect(sizeChoices(product, 15)).toEqual([
      { label: 'M', available: true },
      { label: 'L', available: false },
    ])
    expect(colorAvailable(product, 15, 'L')).toBe(false)
    expect(colorAvailable(product, 10, 'L')).toBe(true)
  })

  it('shows the selected colour images plus the colour-agnostic ones, primary first', () => {
    expect(galleryImages(product, null).map((i) => i.id)).toEqual([1, 2, 3])
    expect(galleryImages(product, 15).map((i) => i.id)).toEqual([1, 2])
    expect(galleryImages(product, 10).map((i) => i.id)).toEqual([1, 3])
  })

  it('validates size and colour before adding to the bag', () => {
    expect(validateSelection(product, { size: null, colorId: null })).toEqual({ size: 'Please select a size', color: 'Please select a colour' })
    expect(validateSelection(product, { size: 'M', colorId: null })).toEqual({ color: 'Please select a colour' })
    expect(validateSelection(product, { size: 'M', colorId: 10 })).toEqual({})
  })

  it('reports a missing variant combination', () => {
    const sparse = productDetail({ variants: [variant(1, 'M', 10, 'Mustard')] })
    expect(validateSelection(sparse, { size: 'L', colorId: 15 })).toEqual({ variant: 'This size and colour combination is not available' })
  })

  it('describes stock', () => {
    expect(stockLabel(product, findVariant(product, 'M', 10))).toEqual({ text: 'In stock', tone: 'ok' })
    expect(stockLabel(product, findVariant(product, 'M', 15))).toEqual({ text: 'Only a few left', tone: 'low' })
    expect(stockLabel(product, findVariant(product, 'L', 15))).toEqual({ text: 'Out of stock', tone: 'out' })
    expect(stockLabel(productDetail({ inStock: false }), undefined)).toEqual({ text: 'Out of stock', tone: 'out' })
  })
})

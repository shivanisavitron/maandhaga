import type { SizeChoice } from '../../components/common/SizeSelector'
import type { ProductDetail, ProductImage, ProductVariant } from '../../types/catalog'

/** Display cap of the quantity picker before a variant is chosen (`availableQty` of the variant takes over). */
export const DEFAULT_MAX_QTY = 10

export interface Selection {
  size: string | null
  colorId: number | null
}

/** Picks the only size / the only colour automatically (e.g. a FREE size product); otherwise the visitor must choose. */
export function defaultSelection(product: ProductDetail): Selection {
  return {
    size: product.sizes.length === 1 ? product.sizes[0].label : null,
    colorId: product.colors.length === 1 ? product.colors[0].id : null,
  }
}

/** Active variant for a size label and colour (colour optional only when the product has no colour options). */
export function findVariant(product: ProductDetail, size: string | null, colorId: number | null): ProductVariant | undefined {
  if (!size) return undefined
  if (colorId === null && product.colors.length > 0) return undefined
  return product.variants.find((v) => v.sizeLabel === size && (colorId === null || v.colorId === colorId))
}

/** Size pills: a size is available when an in-stock variant exists (for the chosen colour, when there is one). */
export function sizeChoices(product: ProductDetail, colorId: number | null): SizeChoice[] {
  return product.sizes.map((s) => ({
    label: s.label,
    available: product.variants.some((v) => v.sizeLabel === s.label && v.inStock && (colorId === null || v.colorId === colorId)),
  }))
}

/** A colour is available when an in-stock variant has it (for the chosen size, when there is one). */
export function colorAvailable(product: ProductDetail, colorId: number, size: string | null): boolean {
  return product.variants.some((v) => v.colorId === colorId && v.inStock && (size === null || v.sizeLabel === size))
}

/** Gallery: the images of the selected colour plus the colour-agnostic ones (all images when no colour is selected). */
export function galleryImages(product: ProductDetail, colorId: number | null): ProductImage[] {
  const images = [...product.images].sort((a, b) => Number(b.primary) - Number(a.primary) || a.sortOrder - b.sortOrder)
  if (colorId === null) return images
  const filtered = images.filter((i) => i.colorId === undefined || i.colorId === null || i.colorId === colorId)
  return filtered.length > 0 ? filtered : images
}

export interface SelectionErrors {
  size?: string
  color?: string
  variant?: string
}

/** What is missing before "Add to bag" may run. Empty object = valid. */
export function validateSelection(product: ProductDetail, sel: Selection): SelectionErrors {
  const errors: SelectionErrors = {}
  if (product.sizes.length > 0 && !sel.size) errors.size = 'Please select a size'
  if (product.colors.length > 1 && sel.colorId === null) errors.color = 'Please select a colour'
  if (Object.keys(errors).length === 0 && !findVariant(product, sel.size, sel.colorId)) {
    errors.variant = 'This size and colour combination is not available'
  }
  return errors
}

export type StockLabel = { text: string; tone: 'ok' | 'low' | 'out' }

export function stockLabel(product: ProductDetail, variant: ProductVariant | undefined): StockLabel {
  if (variant) {
    if (!variant.inStock) return { text: 'Out of stock', tone: 'out' }
    if (variant.lowStock) return { text: 'Only a few left', tone: 'low' }
    return { text: 'In stock', tone: 'ok' }
  }
  return product.inStock ? { text: 'In stock', tone: 'ok' } : { text: 'Out of stock', tone: 'out' }
}

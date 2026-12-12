import { useState } from 'react'
import { catalogApi } from '../../../api/catalog'
import { errorMessage } from '../../../api/errors'
import { wishlistApi } from '../../../api/wishlist'
import { useAppDispatch } from '../../../app/hooks'
import { SizeSelector } from '../../../components/common/SizeSelector'
import { ColorSelector } from '../../product/components/ColorSelector'
import {
  colorAvailable,
  defaultSelection,
  findVariant,
  galleryImages,
  sizeChoices,
  validateSelection,
  type Selection,
  type SelectionErrors,
} from '../../product/selection'
import { useAddToCart } from '../../cart/hooks'
import type { ProductCardData, ProductDetail, ProductVariant } from '../../../types/catalog'
import { wishlistActions } from '../slice'

type Phase = 'idle' | 'loading' | 'picking' | 'adding'

/**
 * "Move to bag" for one wishlist card. A wishlist card has no variant, so nothing is guessed: the product is loaded
 * (`GET /products/{slug}`); when its only size/colour already identifies an in-stock variant it is added straight away,
 * otherwise the visitor picks size and colour. The product leaves the wishlist only after the bag accepted it.
 */
export function MoveToBag({ product }: { product: ProductCardData }) {
  const dispatch = useAppDispatch()
  const { addToCart } = useAddToCart()
  const [phase, setPhase] = useState<Phase>('idle')
  const [detail, setDetail] = useState<ProductDetail | null>(null)
  const [selection, setSelection] = useState<Selection>({ size: null, colorId: null })
  const [errors, setErrors] = useState<SelectionErrors>({})
  const [message, setMessage] = useState<string | null>(null)

  const add = async (d: ProductDetail, variant: ProductVariant, colorId: number | null, fromPicker: boolean) => {
    setPhase('adding')
    setMessage(null)
    const result = await addToCart({
      variantId: variant.id,
      quantity: 1,
      maxQuantity: variant.availableQty,
      snapshot: {
        productName: d.name,
        slug: d.slug,
        imageUrl: galleryImages(d, colorId)[0]?.url,
        size: variant.sizeLabel,
        color: variant.colorName,
        unitPrice: variant.price,
        mrp: variant.mrp,
      },
    })
    if (!result.ok) {
      setMessage(result.message)
      setPhase(fromPicker ? 'picking' : 'idle')
      return
    }
    try {
      dispatch(wishlistActions.wishlistReceived(await wishlistApi.remove(product.id)))
    } catch (e) {
      // The item is in the bag; only the wishlist clean-up failed.
      setMessage(`Added to your bag, but it could not be removed from your wishlist: ${errorMessage(e, 'please try again.')}`)
      setPhase('idle')
    }
  }

  const start = async () => {
    setPhase('loading')
    setMessage(null)
    try {
      const d = await catalogApi.product(product.slug)
      setDetail(d)
      const initial = defaultSelection(d)
      setSelection(initial)
      const variant = findVariant(d, initial.size, initial.colorId)
      if (variant && variant.inStock && Object.keys(validateSelection(d, initial)).length === 0) {
        await add(d, variant, initial.colorId, false)
      } else {
        setPhase('picking')
      }
    } catch (e) {
      setMessage(errorMessage(e, 'Could not load this product.'))
      setPhase('idle')
    }
  }

  const confirm = async () => {
    if (!detail) return
    const found = validateSelection(detail, selection)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const variant = findVariant(detail, selection.size, selection.colorId)
    if (!variant) return
    if (!variant.inStock) {
      setErrors({ variant: 'This size and colour is out of stock' })
      return
    }
    await add(detail, variant, selection.colorId, true)
  }

  if (!product.inStock && phase === 'idle') {
    return <p className="mt-3 text-xs text-muted">Currently sold out</p>
  }

  return (
    <div className="mt-3">
      {phase === 'picking' && detail ? (
        <div className="space-y-4 border border-nude p-4" role="group" aria-label={`Choose options for ${product.name}`}>
          {detail.sizes.length > 0 ? (
            <SizeSelector
              sizes={sizeChoices(detail, selection.colorId)}
              value={selection.size}
              onChange={(size) => {
                setErrors({})
                setSelection((s) => ({ ...s, size }))
              }}
              error={errors.size ?? errors.variant}
            />
          ) : null}
          {detail.colors.length > 1 ? (
            <ColorSelector
              colors={detail.colors}
              value={selection.colorId}
              onChange={(colorId) => {
                setErrors({})
                setSelection((s) => ({ ...s, colorId }))
              }}
              isAvailable={(id) => colorAvailable(detail, id, selection.size)}
              error={errors.color}
            />
          ) : null}
          <div className="flex gap-2">
            <button type="button" onClick={() => void confirm()} className="btn btn-primary flex-1 px-4">
              Add to bag
            </button>
            <button
              type="button"
              onClick={() => {
                setPhase('idle')
                setErrors({})
              }}
              className="btn btn-outline px-4"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void start()}
          disabled={phase === 'loading' || phase === 'adding'}
          aria-label={`Move ${product.name} to bag`}
          className="btn btn-outline w-full"
        >
          {phase === 'loading' || phase === 'adding' ? 'Moving...' : 'Move to bag'}
        </button>
      )}
      {message ? (
        <p role="alert" className="field-error">
          {message}
        </p>
      ) : null}
    </div>
  )
}

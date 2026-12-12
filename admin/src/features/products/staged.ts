import { errorMessage } from '../../api/errors'
import type { AdminProduct } from '../../types/catalog'
import { productsApi } from './api'
import type { StagedImage } from './validation'

export interface StagedUploadResult {
  product: AdminProduct | null
  /** One message per image that could not be saved. */
  errors: string[]
}

/**
 * Save images chosen before the product existed, one request each so the order, colour and alt text of every image
 * are kept. The first image becomes the primary image. A failure never stops the remaining images.
 */
export async function uploadStagedImages(productId: number, images: StagedImage[]): Promise<StagedUploadResult> {
  let product: AdminProduct | null = null
  const errors: string[] = []
  let first = true
  for (const img of images) {
    const opts = { colorId: img.colorId ? Number(img.colorId) : null, altText: img.altText.trim() || undefined, primary: first }
    try {
      if (img.kind === 'file' && img.file) product = await productsApi.uploadImages(productId, [img.file], opts)
      else if (img.kind === 'asset' && img.asset) product = await productsApi.attachImage(productId, img.asset.id, opts)
      first = false
    } catch (e) {
      errors.push(`${img.name}: ${errorMessage(e)}`)
    }
  }
  return { product, errors }
}

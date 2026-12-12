import { useState } from 'react'
import type { ProductImage } from '../../../types/catalog'
import { cn } from '../../../utils/cn'
import { mediaUrl } from '../../../utils/url'

/** Large image with a thumbnail strip (buttons, keyboard accessible). Give it a `key` of the image set to reset the selection. */
export function ProductGallery({ images, productName }: { images: ProductImage[]; productName: string }) {
  const [index, setIndex] = useState(0)

  if (images.length === 0) {
    return (
      <div className="flex aspect-[3/4] items-center justify-center bg-beige font-serif text-xl text-muted" role="img" aria-label={`${productName}, no image available`}>
        {productName}
      </div>
    )
  }
  const current = images[Math.min(index, images.length - 1)]
  return (
    <div className="flex flex-col-reverse gap-4 lg:flex-row">
      {images.length > 1 ? (
        <ul className="flex gap-3 overflow-x-auto lg:max-h-[40rem] lg:flex-col lg:overflow-y-auto" aria-label="Product images">
          {images.map((img, i) => (
            <li key={img.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                aria-current={i === index ? 'true' : undefined}
                className={cn('block h-24 w-[4.5rem] overflow-hidden border bg-beige transition-colors', i === index ? 'border-charcoal' : 'border-transparent hover:border-nude')}
              >
                <img src={mediaUrl(img.url)} alt="" width={72} height={96} loading="lazy" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="aspect-[3/4] flex-1 overflow-hidden bg-beige">
        <img
          key={current.id}
          src={mediaUrl(current.url)}
          alt={current.altText || `${productName} - view ${index + 1}`}
          width={900}
          height={1200}
          fetchPriority="high"
          className="h-full w-full object-cover"
        />
      </div>
    </div>
  )
}

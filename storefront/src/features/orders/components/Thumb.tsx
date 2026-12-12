import { cn } from '../../../utils/cn'
import { mediaUrl } from '../../../utils/url'

/** Product thumbnail of an order line. The image is decorative (the product name sits right next to it). */
export function Thumb({ src, className }: { src?: string; className?: string }) {
  const url = mediaUrl(src)
  return (
    <div className={cn('shrink-0 overflow-hidden bg-beige', className)}>
      {url ? <img src={url} alt="" width={96} height={128} loading="lazy" className="h-full w-full object-cover" /> : null}
    </div>
  )
}

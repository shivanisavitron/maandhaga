import clsx from 'clsx'
import { useRef, useState } from 'react'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { SelectField } from '../../../components/common/fields'
import { ImagePicker } from '../../../components/common/ImagePicker'
import { Button, ErrorBanner, IconButton } from '../../../components/common/ui'
import type { AdminProduct, ProductColor, ProductImage } from '../../../types/catalog'
import { validateImageFile } from '../../media/api'
import { productsApi } from '../api'
import { moveItem } from '../validation'

interface Props {
  product: AdminProduct
  colors: ProductColor[]
  onProductChange: (p: AdminProduct) => void
}

function ImageCard({
  image,
  index,
  count,
  colors,
  busy,
  canMoveUp,
  onMove,
  onMakePrimary,
  onColor,
  onAlt,
  onDelete,
}: {
  image: ProductImage
  index: number
  count: number
  colors: ProductColor[]
  busy: boolean
  canMoveUp: boolean
  onMove: (delta: number) => void
  onMakePrimary: () => void
  onColor: (colorId: string) => void
  onAlt: (alt: string) => void
  onDelete: () => void
}) {
  const [alt, setAlt] = useState(image.altText ?? '')
  const label = `image ${index + 1}`
  return (
    <li className={clsx('flex flex-col border bg-brand-white', image.primary ? 'border-charcoal' : 'border-nude/60')}>
      <div className="relative">
        <img src={image.url} alt={image.altText ?? ''} loading="lazy" className="aspect-[4/5] w-full bg-beige object-cover" />
        {image.primary ? <span className="absolute left-2 top-2 rounded-sm bg-charcoal px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-brand-white">Primary</span> : null}
      </div>
      <div className="space-y-2 p-2.5">
        <div className="flex items-center justify-between gap-1">
          <div className="flex">
            <IconButton icon="arrowUp" label={`Move ${label} earlier`} className="size-8" disabled={busy || !canMoveUp} onClick={() => onMove(-1)} />
            <IconButton icon="arrowDown" label={`Move ${label} later`} className="size-8" disabled={busy || index >= count - 1} onClick={() => onMove(1)} />
          </div>
          <IconButton icon="trash" label={`Delete ${label}`} className="size-8 text-danger" disabled={busy} onClick={onDelete} />
        </div>
        <SelectField label={`Colour of ${label}`} hideLabel value={image.colorId ? String(image.colorId) : ''} disabled={busy} onChange={(e) => onColor(e.target.value)} selectClassName="h-9">
          <option value="">All colours</option>
          {colors.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <input
          aria-label={`Alt text of ${label}`}
          placeholder="Alt text"
          value={alt}
          disabled={busy}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={() => {
            if (alt.trim() !== (image.altText ?? '')) onAlt(alt.trim())
          }}
          className="h-9 w-full rounded-sm border border-nude bg-brand-white px-2 text-sm text-charcoal hover:border-charcoal/40 focus:border-charcoal"
        />
        {!image.primary ? (
          <Button variant="secondary" size="sm" className="w-full" disabled={busy} onClick={onMakePrimary} aria-label={`Make ${label} primary`}>
            Make primary
          </Button>
        ) : null}
      </div>
    </li>
  )
}

/** Image management of a saved product. Every action is saved immediately and the product is refreshed. */
export function ProductImagesEditor({ product, colors, onProductChange }: Props) {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [colorId, setColorId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [deleting, setDeleting] = useState<ProductImage | null>(null)

  const images = product.images

  async function run(action: () => Promise<AdminProduct>, success?: string) {
    setBusy(true)
    setError(null)
    try {
      onProductChange(await action())
      if (success) toast.success(success)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function upload(files: File[]) {
    if (files.length === 0) return
    const invalid = files.map(validateImageFile).filter((m): m is string => m !== null)
    if (invalid.length > 0) {
      setError(invalid.join(' '))
      return
    }
    if (files.length > 10) {
      setError('You can upload at most 10 images at a time.')
      return
    }
    await run(() => productsApi.uploadImages(product.id, files, { colorId: colorId ? Number(colorId) : null }), files.length === 1 ? 'Image added.' : `${files.length} images added.`)
  }

  function move(index: number, delta: number) {
    const ids = moveItem(
      images.map((i) => i.id),
      index,
      index + delta,
    )
    void run(() => productsApi.reorderImages(product.id, ids))
  }

  function setColor(image: ProductImage, value: string) {
    void run(() => productsApi.patchImage(product.id, image.id, value ? { colorId: Number(value) } : { clearColor: true }))
  }

  async function confirmDelete() {
    if (!deleting) return
    onProductChange(await productsApi.removeImage(product.id, deleting.id))
    toast.success('Image removed.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      {error ? <ErrorBanner message={error} /> : null}

      <div className="flex flex-wrap items-end gap-3">
        <SelectField label="Colour for new uploads" value={colorId} onChange={(e) => setColorId(e.target.value)} className="w-52" hint="Optional. Shows these images when the colour is chosen.">
          <option value="">All colours</option>
          {colors.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          aria-label="Choose product images to upload"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void upload(files)
          }}
        />
        <Button variant="secondary" icon="upload" loading={busy} onClick={() => inputRef.current?.click()}>
          Upload images
        </Button>
        <Button variant="secondary" icon="image" disabled={busy} onClick={() => setPickerOpen(true)}>
          Choose from library
        </Button>
      </div>
      <p className="text-xs text-muted">JPEG, PNG, WebP or GIF, up to 5 MB each, 20 images per product. The primary image comes first; use the arrows to set the order of the rest.</p>

      {images.length === 0 ? (
        <p className="rounded-sm border border-dashed border-nude px-4 py-8 text-center text-sm text-muted">No images yet. The first image you add becomes the primary image.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img, i) => (
            <ImageCard
              key={`${img.id}:${img.altText ?? ''}`}
              image={img}
              index={i}
              count={images.length}
              colors={colors}
              busy={busy}
              canMoveUp={i > 0 && !images[i - 1].primary}
              onMove={(d) => move(i, d)}
              onMakePrimary={() => void run(() => productsApi.patchImage(product.id, img.id, { primary: true }), 'Primary image changed.')}
              onColor={(v) => setColor(img, v)}
              onAlt={(alt) => void run(() => productsApi.patchImage(product.id, img.id, { altText: alt }))}
              onDelete={() => setDeleting(img)}
            />
          ))}
        </ul>
      )}

      <ImagePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Add an image from the library"
        onSelect={(asset) => void run(() => productsApi.attachImage(product.id, asset.id, { colorId: colorId ? Number(colorId) : null }), 'Image added.')}
      />

      <ConfirmDialog open={deleting !== null} title="Remove this image?" confirmLabel="Remove image" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        {deleting ? <img src={deleting.url} alt="" className="mx-auto max-h-40 object-contain" /> : null}
        <p>The image is removed from this product. Its file is deleted too when nothing else uses it.</p>
      </ConfirmDialog>
    </div>
  )
}

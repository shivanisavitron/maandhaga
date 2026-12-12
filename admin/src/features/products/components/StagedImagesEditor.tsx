import { useEffect, useRef, useState } from 'react'
import { SelectField } from '../../../components/common/fields'
import { ImagePicker } from '../../../components/common/ImagePicker'
import { Button, ErrorBanner, IconButton } from '../../../components/common/ui'
import type { ProductColor } from '../../../types/catalog'
import { validateImageFile } from '../../media/api'
import { moveItem, type StagedImage } from '../validation'

interface Props {
  value: StagedImage[]
  onChange: (next: StagedImage[]) => void
  /** Colours that may be assigned to an image (the ones picked for the variants). */
  colors: ProductColor[]
}

let counter = 0
const nextId = () => `staged-${++counter}`

/** Image selection for a product that is not saved yet. The images are uploaded right after the product is created. */
export function StagedImagesEditor({ value, onChange, colors }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  })
  // Free the blob URLs of staged files when the editor goes away.
  useEffect(
    () => () => {
      for (const img of latest.current) if (img.kind === 'file') URL.revokeObjectURL(img.previewUrl)
    },
    [],
  )

  function addFiles(files: File[]) {
    const problems = files.map(validateImageFile).filter((m): m is string => m !== null)
    const ok = files.filter((f) => validateImageFile(f) === null)
    if (value.length + ok.length > 20) {
      setError('A product can have at most 20 images.')
      return
    }
    setError(problems.length > 0 ? problems.join(' ') : null)
    onChange([...value, ...ok.map((file): StagedImage => ({ id: nextId(), kind: 'file', file, previewUrl: URL.createObjectURL(file), name: file.name, colorId: '', altText: '' }))])
  }

  function update(id: string, patch: Partial<StagedImage>) {
    onChange(value.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  }

  function remove(img: StagedImage) {
    if (img.kind === 'file') URL.revokeObjectURL(img.previewUrl)
    onChange(value.filter((i) => i.id !== img.id))
  }

  return (
    <div className="space-y-4">
      {error ? <ErrorBanner message={error} /> : null}
      <div className="flex flex-wrap gap-3">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          aria-label="Choose product images"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            addFiles(files)
          }}
        />
        <Button variant="secondary" icon="upload" onClick={() => inputRef.current?.click()}>
          Add images
        </Button>
        <Button variant="secondary" icon="image" onClick={() => setPickerOpen(true)}>
          Choose from library
        </Button>
      </div>
      <p className="text-xs text-muted">JPEG, PNG, WebP or GIF, up to 5 MB each. The first image is the primary image. Images are uploaded when you create the product.</p>

      {value.length === 0 ? (
        <p className="rounded-sm border border-dashed border-nude px-4 py-8 text-center text-sm text-muted">No images selected yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {value.map((img, i) => (
            <li key={img.id} className="flex flex-col border border-nude/60 bg-brand-white">
              <div className="relative">
                <img src={img.previewUrl} alt={img.altText || img.name} className="aspect-[4/5] w-full bg-beige object-cover" />
                {i === 0 ? <span className="absolute left-2 top-2 rounded-sm bg-charcoal px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-brand-white">Primary</span> : null}
              </div>
              <div className="space-y-2 p-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex">
                    <IconButton icon="arrowUp" label={`Move ${img.name} earlier`} className="size-8" disabled={i === 0} onClick={() => onChange(moveItem(value, i, i - 1))} />
                    <IconButton icon="arrowDown" label={`Move ${img.name} later`} className="size-8" disabled={i === value.length - 1} onClick={() => onChange(moveItem(value, i, i + 1))} />
                  </div>
                  <IconButton icon="trash" label={`Remove ${img.name}`} className="size-8 text-danger" onClick={() => remove(img)} />
                </div>
                <SelectField label={`Colour of ${img.name}`} hideLabel value={img.colorId} onChange={(e) => update(img.id, { colorId: e.target.value })} selectClassName="h-9">
                  <option value="">All colours</option>
                  {colors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
                <input
                  aria-label={`Alt text of ${img.name}`}
                  placeholder="Alt text"
                  value={img.altText}
                  onChange={(e) => update(img.id, { altText: e.target.value })}
                  className="h-9 w-full rounded-sm border border-nude bg-brand-white px-2 text-sm text-charcoal hover:border-charcoal/40 focus:border-charcoal"
                />
                <p className="truncate text-xs text-muted" title={img.name}>
                  {img.name}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ImagePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Add an image from the library"
        onSelect={(asset) =>
          onChange([...value, { id: nextId(), kind: 'asset', asset, previewUrl: asset.url, name: asset.originalFilename ?? `Image ${asset.id}`, colorId: '', altText: asset.altText ?? '' }])
        }
      />
    </div>
  )
}

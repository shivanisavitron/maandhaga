import clsx from 'clsx'
import { useRef, useState, type DragEvent } from 'react'
import { errorCode, errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { Pagination } from '../../../components/common/Pagination'
import { Button, EmptyState, ErrorBanner, IconButton, Skeleton } from '../../../components/common/ui'
import { useQuery } from '../../../hooks/useQuery'
import type { MediaAsset } from '../../../types/catalog'
import { formatBytes } from '../../../utils/format'
import { mediaApi, validateImageFile } from '../api'

interface MediaLibraryProps {
  /** `manage` shows delete controls; `select` makes each image choosable through `onSelect`. */
  mode: 'manage' | 'select'
  onSelect?: (asset: MediaAsset) => void
  pageSize?: number
}

/** Upload zone + paged image grid, shared by the media page and the ImagePicker dialog. */
export function MediaLibrary({ mode, onSelect, pageSize = 24 }: MediaLibraryProps) {
  const toast = useToast()
  const [page, setPage] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadErrors, setUploadErrors] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<MediaAsset | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const query = useQuery((signal) => mediaApi.list(page, pageSize, signal), `${page}:${pageSize}`)
  const data = query.data

  async function uploadFiles(files: File[]) {
    if (files.length === 0) return
    setUploading(true)
    const errors: string[] = []
    let done = 0
    for (const file of files) {
      const invalid = validateImageFile(file)
      if (invalid) {
        errors.push(invalid)
        continue
      }
      try {
        await mediaApi.upload(file)
        done++
      } catch (e) {
        errors.push(`"${file.name}": ${errorMessage(e)}`)
      }
    }
    setUploadErrors(errors)
    setUploading(false)
    if (done > 0) {
      toast.success(done === 1 ? 'Image uploaded.' : `${done} images uploaded.`)
      if (page !== 0) setPage(0)
      else query.reload()
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    void uploadFiles(Array.from(e.dataTransfer.files))
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      await mediaApi.remove(pendingDelete.id)
    } catch (e) {
      if (errorCode(e) === 'MEDIA_IN_USE') {
        throw new Error('This image is still used by a product, category, banner or another page. Replace it there first, then delete it here.')
      }
      throw e
    }
    toast.success('Image deleted.')
    setPendingDelete(null)
    // Deleting the last item of a later page would leave an empty page behind.
    if (data && data.items.length === 1 && page > 0) setPage(page - 1)
    else query.reload()
  }

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={clsx(
          'flex flex-col items-center justify-center gap-2 rounded-sm border border-dashed px-4 py-6 text-center transition-colors duration-150',
          dragging ? 'border-charcoal bg-beige' : 'border-nude bg-beige/30',
        )}
      >
        <p className="text-sm text-charcoal">Drag images here, or</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="sr-only"
          aria-label="Choose images to upload"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void uploadFiles(files)
          }}
        />
        <Button variant="secondary" icon="upload" loading={uploading} onClick={() => inputRef.current?.click()}>
          Upload images
        </Button>
        <p className="text-xs text-muted">JPEG, PNG, WebP or GIF, up to 5 MB each.</p>
      </div>

      {uploadErrors.length > 0 ? (
        <div role="alert" className="rounded-sm border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          <p className="font-medium">Some files were not uploaded</p>
          <ul className="mt-1 list-inside list-disc">
            {uploadErrors.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}

      {query.loading && !data ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" aria-label="Loading images">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i}>
              <Skeleton className="aspect-[4/5] w-full" />
            </li>
          ))}
        </ul>
      ) : null}

      {data && data.items.length === 0 ? <EmptyState title="No images yet" message="Upload your first image. It will be available to products, banners and collections." /> : null}

      {data && data.items.length > 0 ? (
        <ul className={clsx('grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6', query.loading && 'opacity-60')}>
          {data.items.map((asset) => {
            const name = asset.altText || asset.originalFilename || `Image ${asset.id}`
            const img = <img src={asset.url} alt={asset.altText ?? ''} width={asset.width} height={asset.height} loading="lazy" className="aspect-[4/5] w-full bg-beige object-cover" />
            return (
              <li key={asset.id} className="group relative border border-nude/50 bg-brand-white">
                {mode === 'select' ? (
                  <button type="button" onClick={() => onSelect?.(asset)} aria-label={`Select ${name}`} className="block w-full text-left transition-opacity hover:opacity-90">
                    {img}
                  </button>
                ) : (
                  img
                )}
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs text-charcoal" title={asset.originalFilename}>
                      {asset.originalFilename ?? `Image ${asset.id}`}
                    </p>
                    <p className="text-[11px] text-muted">
                      {asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ''}
                      {formatBytes(asset.sizeBytes)}
                    </p>
                  </div>
                  {mode === 'manage' ? <IconButton icon="trash" label={`Delete ${name}`} className="size-8 text-danger" onClick={() => setPendingDelete(asset)} /> : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}

      {data && data.totalItems > 0 ? (
        <Pagination page={data.page} size={data.size} totalItems={data.totalItems} totalPages={data.totalPages} onPageChange={setPage} />
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this image?"
        confirmLabel="Delete image"
        danger
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      >
        {pendingDelete ? (
          <>
            <img src={pendingDelete.url} alt="" className="mx-auto max-h-40 object-contain" />
            <p>
              <strong>{pendingDelete.originalFilename ?? `Image ${pendingDelete.id}`}</strong> and its file will be removed permanently.
            </p>
            <p className="text-muted">Images that a product, category, banner or other content still uses cannot be deleted.</p>
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}

import { useState } from 'react'
import { ImagePicker } from './ImagePicker'
import { Button } from './ui'

interface ImageFieldProps {
  label: string
  /** Current image URL (server relative or absolute); empty = none. */
  value: string
  onChange: (url: string) => void
  hint?: string
  error?: string
}

/** Form field that stores an image URL chosen through the media library (ImagePicker). */
export function ImageField({ label, value, onChange, hint, error }: ImageFieldProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wider text-muted">{label}</span>
      <div className="flex items-center gap-3">
        {value ? (
          <img src={value} alt="" className="size-20 rounded-sm border border-nude/50 bg-beige object-cover" />
        ) : (
          <div className="flex size-20 items-center justify-center rounded-sm border border-dashed border-nude bg-beige/40 text-xs text-muted">None</div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon="image" onClick={() => setOpen(true)} aria-label={value ? `Change ${label}` : `Choose ${label}`}>
            {value ? 'Change' : 'Choose image'}
          </Button>
          {value ? (
            <Button variant="ghost" size="sm" onClick={() => onChange('')} aria-label={`Remove ${label}`}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      {hint && !error ? <p className="text-xs text-muted">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
      <ImagePicker open={open} onClose={() => setOpen(false)} onSelect={(asset) => onChange(asset.url)} title={`Choose ${label.toLowerCase()}`} />
    </div>
  )
}

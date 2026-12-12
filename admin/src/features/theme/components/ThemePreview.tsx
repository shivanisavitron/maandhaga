import { isHex, type Palette } from '../contrast'

/** Falls back to a neutral value while a colour is half-typed, so the preview never breaks. */
function pick(value: string, fallback: string): string {
  return isHex(value) ? value.trim() : fallback
}

interface ThemePreviewProps {
  palette: Palette
  brandName: string
  tagline: string
  announcement: string
}

/**
 * A miniature storefront painted with the draft colours. Colours are applied inline on this wrapper only, so
 * the admin itself is never recoloured. It is decorative: the real values live in the form beside it.
 */
export function ThemePreview({ palette, brandName, tagline, announcement }: ThemePreviewProps) {
  const white = pick(palette.white, '#FFFFFF')
  const beige = pick(palette.beige, '#F5F0E8')
  const nude = pick(palette.nude, '#D8C3B0')
  const charcoal = pick(palette.charcoal, '#252525')
  const muted = pick(palette.muted, '#777777')
  return (
    <div role="img" aria-label="Preview of the storefront with the chosen colours" data-testid="theme-preview" className="overflow-hidden rounded-sm border border-nude/60 text-left" style={{ backgroundColor: white, color: charcoal }}>
      <div data-testid="preview-announcement" className="px-3 py-1.5 text-center text-[11px] tracking-wide" style={{ backgroundColor: charcoal, color: white }}>
        {announcement}
      </div>
      <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: nude }}>
        <span className="font-serif text-xl tracking-widest" style={{ color: charcoal }}>
          {brandName}
        </span>
        <span className="flex gap-3 text-[11px]" style={{ color: muted }}>
          <span>Shop</span>
          <span>Collections</span>
          <span>About</span>
        </span>
      </div>
      <div data-testid="preview-hero" className="px-4 py-8 text-center" style={{ backgroundColor: beige }}>
        <p className="font-serif text-2xl leading-tight" style={{ color: charcoal }}>
          {tagline}
        </p>
        <p className="mx-auto mt-2 max-w-xs text-xs" style={{ color: muted }}>
          A short line that supports the headline.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <span data-testid="preview-button" className="rounded-sm px-4 py-2 text-xs" style={{ backgroundColor: charcoal, color: white }}>
            Shop Now
          </span>
          <span className="rounded-sm border px-4 py-2 text-xs" style={{ borderColor: nude, color: charcoal, backgroundColor: white }}>
            Explore Collection
          </span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 p-4">
        {['Product one', 'Product two', 'Product three'].map((name) => (
          <div key={name}>
            <div className="aspect-[3/4] rounded-sm" style={{ backgroundColor: nude }} />
            <p className="mt-1.5 text-[11px]" style={{ color: charcoal }}>
              {name}
            </p>
            <p className="text-[11px]" style={{ color: muted }}>
              Price
            </p>
          </div>
        ))}
      </div>
      <div className="border-t px-4 py-3 text-[11px]" style={{ backgroundColor: beige, borderColor: nude, color: muted }}>
        Footer links and contact details
      </div>
    </div>
  )
}

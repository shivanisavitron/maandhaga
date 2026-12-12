/** Small round colour swatch; the colour name is always rendered next to it for accessibility. */
export function ColorDot({ hex, size = 14 }: { hex?: string | null; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full border border-charcoal/20"
      style={{ width: size, height: size, backgroundColor: hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : 'transparent' }}
    />
  )
}

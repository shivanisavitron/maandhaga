/** WCAG 2.x contrast helpers, matching the API's `contrast` block (docs/api/cms.md). */

export const TOKENS = ['white', 'beige', 'nude', 'charcoal', 'muted'] as const
export type Token = (typeof TOKENS)[number]
export type Palette = Record<Token, string>

export const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/

export function isHex(value: string): boolean {
  return HEX_PATTERN.test(value.trim())
}

function channel(v: number): number {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

export function luminance(hex: string): number {
  const h = hex.trim().replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** Contrast ratio of two #RRGGBB colours, rounded to 2 decimals; NaN when either is not a valid hex. */
export function contrastRatio(a: string, b: string): number {
  if (!isHex(a) || !isHex(b)) return Number.NaN
  const la = luminance(a)
  const lb = luminance(b)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100
}

export interface ContrastPair {
  id: 'charcoalOnWhite' | 'charcoalOnBeige' | 'mutedOnWhite' | 'mutedOnBeige'
  label: string
  text: Token
  background: Token
}

export const PAIRS: ContrastPair[] = [
  { id: 'charcoalOnWhite', label: 'Charcoal text on white', text: 'charcoal', background: 'white' },
  { id: 'charcoalOnBeige', label: 'Charcoal text on beige', text: 'charcoal', background: 'beige' },
  { id: 'mutedOnWhite', label: 'Muted text on white', text: 'muted', background: 'white' },
  { id: 'mutedOnBeige', label: 'Muted text on beige', text: 'muted', background: 'beige' },
]

export function draftRatios(palette: Palette): Record<ContrastPair['id'], number> {
  return Object.fromEntries(PAIRS.map((p) => [p.id, contrastRatio(palette[p.text], palette[p.background])])) as Record<ContrastPair['id'], number>
}

export const TOKEN_INFO: Record<Token, { label: string; role: string }> = {
  white: { label: 'White', role: 'Page background and cards' },
  beige: { label: 'Beige', role: 'Soft sections, table headers, hover' },
  nude: { label: 'Nude', role: 'Borders and accents' },
  charcoal: { label: 'Charcoal', role: 'Headings, body text and buttons' },
  muted: { label: 'Muted', role: 'Secondary text and captions' },
}

export function normalisePalette(p: Palette): Palette {
  return Object.fromEntries(TOKENS.map((t) => [t, p[t].trim().toUpperCase()])) as Palette
}

export function samePalette(a: Palette, b: Palette): boolean {
  return TOKENS.every((t) => a[t].trim().toUpperCase() === b[t].trim().toUpperCase())
}

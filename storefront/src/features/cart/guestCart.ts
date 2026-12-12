import type { GuestCartLine } from '../../api/cart'
import { readJson, removeKey, writeJson } from '../../utils/storage'

/**
 * Guest cart contract (localStorage key below). Each stored line is a superset of the `POST /cart/merge` item
 * `{ variantId, quantity }`; the optional display fields let the cart drawer render a guest bag without calling the
 * API. Prices shown for guests are display-only: the server re-prices everything after login.
 */
export const GUEST_CART_KEY = 'maandhaga.guestCart.v1'

export interface GuestLine extends GuestCartLine {
  productName?: string
  slug?: string
  imageUrl?: string
  size?: string
  color?: string
  unitPrice?: number
  mrp?: number
  /** Stock cap known when the line was added (display-only: the server re-checks stock on merge). */
  maxQuantity?: number
}

function valid(line: unknown): line is GuestLine {
  if (!line || typeof line !== 'object') return false
  const l = line as GuestLine
  return Number.isInteger(l.variantId) && l.variantId > 0 && Number.isInteger(l.quantity) && l.quantity > 0
}

export function loadGuestCart(): GuestLine[] {
  const raw = readJson<unknown>(GUEST_CART_KEY, [])
  return Array.isArray(raw) ? raw.filter(valid) : []
}

export function saveGuestCart(lines: GuestLine[]): void {
  if (lines.length === 0) removeKey(GUEST_CART_KEY)
  else writeJson(GUEST_CART_KEY, lines)
}

export function clearGuestCart(): void {
  removeKey(GUEST_CART_KEY)
}

/** Adds `line.quantity` to an existing variant line (capped by `maxQuantity` when given) or appends a new line. */
export function addToGuestLines(lines: GuestLine[], line: GuestLine, maxQuantity?: number): GuestLine[] {
  const cap = maxQuantity && maxQuantity > 0 ? maxQuantity : 99
  const existing = lines.find((l) => l.variantId === line.variantId)
  if (!existing) return [...lines, { ...line, quantity: Math.min(line.quantity, cap) }]
  return lines.map((l) =>
    l.variantId === line.variantId ? { ...l, ...line, quantity: Math.min(l.quantity + line.quantity, cap) } : l,
  )
}

/** Sets the absolute quantity of a guest line (clamped to 1..cap); an unknown variant leaves the lines untouched. */
export function setGuestQuantity(lines: GuestLine[], variantId: number, quantity: number): GuestLine[] {
  return lines.map((l) => {
    if (l.variantId !== variantId) return l
    const cap = l.maxQuantity && l.maxQuantity > 0 ? l.maxQuantity : 99
    return { ...l, quantity: Math.max(1, Math.min(Math.floor(quantity), cap)) }
  })
}

export function removeGuestLine(lines: GuestLine[], variantId: number): GuestLine[] {
  return lines.filter((l) => l.variantId !== variantId)
}

export function guestItemCount(lines: GuestLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0)
}

/** The exact `POST /cart/merge` payload for the stored lines. */
export function toMergeItems(lines: GuestLine[]): GuestCartLine[] {
  return lines.map(({ variantId, quantity }) => ({ variantId, quantity }))
}

import type { Cart, CartSummary, CartWarning, MergeResult, StockStatus } from '../../types/cart'
import type { GuestLine } from './guestCart'

/** One bag line as the UI sees it: a server cart item (signed in) or a stored guest line. */
export interface CartLineModel {
  /** Stable React key. */
  key: string
  source: 'server' | 'guest'
  /** Cart item id (server lines only): what PATCH/DELETE `/cart/items/{itemId}` take. */
  itemId?: number
  variantId: number
  productName: string
  slug?: string
  imageUrl?: string
  size?: string
  color?: string
  quantity: number
  /** Unit price: display only for guests, authoritative for server lines. */
  unitPrice?: number
  mrp?: number
  /** Server lines only: the server's line total (0 when the line is not purchasable). Never computed on the client. */
  lineTotal?: number
  /** Upper bound of the quantity picker (server: `min(stock, per-item max)`; guest: the stock known when added). */
  maxQuantity: number
  stockStatus?: StockStatus
  purchasable: boolean
  warnings: CartWarning[]
}

const GUEST_FALLBACK_MAX = 10

export function toLineModels(authenticated: boolean, cart: Cart | null, guest: GuestLine[]): CartLineModel[] {
  if (authenticated) {
    return (cart?.items ?? []).map((i) => ({
      key: `item-${i.id}`,
      source: 'server' as const,
      itemId: i.id,
      variantId: i.variantId,
      productName: i.productName,
      slug: i.slug,
      imageUrl: i.imageUrl,
      size: i.size,
      color: i.color,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      mrp: i.mrp,
      lineTotal: i.lineTotal,
      maxQuantity: i.maxQuantity,
      stockStatus: i.stockStatus,
      purchasable: i.purchasable,
      warnings: i.warnings ?? [],
    }))
  }
  return guest.map((g) => ({
    key: `variant-${g.variantId}`,
    source: 'guest' as const,
    variantId: g.variantId,
    productName: g.productName ?? 'Item in your bag',
    slug: g.slug,
    imageUrl: g.imageUrl,
    size: g.size,
    color: g.color,
    quantity: g.quantity,
    unitPrice: g.unitPrice,
    mrp: g.mrp,
    maxQuantity: g.maxQuantity && g.maxQuantity > 0 ? g.maxQuantity : GUEST_FALLBACK_MAX,
    purchasable: true,
    warnings: [],
  }))
}

/** Progress towards free shipping, from the SERVER numbers (`freeShippingThreshold`, `amountToFreeShipping`). */
export interface ShippingProgress {
  /** 0..1 */
  ratio: number
  remaining: number
  unlocked: boolean
}

export function freeShippingProgress(summary: Pick<CartSummary, 'freeShippingThreshold' | 'amountToFreeShipping' | 'subtotal'>): ShippingProgress | null {
  const { freeShippingThreshold: threshold, amountToFreeShipping: remaining, subtotal } = summary
  if (!(threshold > 0) || !(subtotal > 0)) return null
  if (remaining <= 0) return { ratio: 1, remaining: 0, unlocked: true }
  return { ratio: Math.min(1, Math.max(0, (threshold - remaining) / threshold)), remaining, unlocked: false }
}

/** Short stock hint for a line (null when the line is fine). */
export function stockNote(line: Pick<CartLineModel, 'stockStatus' | 'maxQuantity'>): string | null {
  switch (line.stockStatus) {
    case 'LOW_STOCK':
      return line.maxQuantity > 0 ? `Only ${line.maxQuantity} left` : 'Only a few left'
    case 'OUT_OF_STOCK':
      return 'Out of stock'
    case 'UNAVAILABLE':
      return 'No longer available'
    default:
      return null
  }
}

/** True when the server says the bag cannot be checked out as it is. */
export function cartBlocksCheckout(cart: Cart | null): boolean {
  return !cart || cart.items.length === 0 || cart.summary.hasIssues
}

const SKIPPED: Record<string, string> = {
  VARIANT_NOT_FOUND: 'is no longer available',
  PRODUCT_UNAVAILABLE: 'is no longer available',
  OUT_OF_STOCK: 'is out of stock',
}

/**
 * Plain-language notices for the answer of `POST /cart/merge`: skipped lines and lines whose quantity was reduced.
 * Names come from the guest lines (the merge answer only carries variant ids).
 */
export function describeMerge(result: Pick<MergeResult, 'merged' | 'skipped'>, guest: GuestLine[]): string[] {
  const name = (variantId: number) => guest.find((g) => g.variantId === variantId)?.productName ?? 'An item from your bag'
  const notices: string[] = []
  for (const s of result.skipped ?? []) {
    notices.push(`${name(s.variantId)} ${SKIPPED[s.reason ?? ''] ?? 'could not be added to your bag'} and was left out.`)
  }
  for (const m of result.merged ?? []) {
    if (!m.reason) continue
    notices.push(
      m.reason === 'MAX_QUANTITY_EXCEEDED'
        ? `${name(m.variantId)}: quantity limited to ${m.quantity} per order.`
        : `${name(m.variantId)}: only ${m.quantity} available, quantity reduced from ${m.requestedQuantity}.`,
    )
  }
  return notices
}

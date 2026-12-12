import type { Order, Quote } from '../../types/checkout'

/** What the order summary renders, independent of whether it comes from a quote or a placed order. */
export interface SummaryLine {
  key: string
  name: string
  slug?: string
  imageUrl?: string
  size?: string
  color?: string
  quantity: number
  lineTotal: number
  warning?: string
}

export interface SummaryModel {
  lines: SummaryLine[]
  subtotal: number
  discount: number
  shipping: number
  codFee: number
  taxIncluded: number
  total: number
  couponCode?: string
}

export function fromQuote(q: Quote): SummaryModel {
  return {
    lines: q.items.map((i) => ({
      key: String(i.variantId),
      name: i.productName,
      slug: i.productSlug,
      imageUrl: i.imageUrl,
      size: i.size,
      color: i.color,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
      warning: i.warnings?.[0]?.message,
    })),
    subtotal: q.subtotal,
    discount: q.discount,
    shipping: q.shipping,
    codFee: q.codFee,
    taxIncluded: q.taxIncluded,
    total: q.total,
    couponCode: q.coupon?.valid ? q.coupon.code : undefined,
  }
}

export function fromOrder(o: Order): SummaryModel {
  return {
    lines: o.items.map((i) => ({
      key: String(i.id),
      name: i.productName,
      slug: i.productSlug,
      imageUrl: i.imageUrl,
      size: i.size,
      color: i.color,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    codFee: o.codFee,
    taxIncluded: o.taxIncluded,
    total: o.total,
    couponCode: o.couponCode,
  }
}

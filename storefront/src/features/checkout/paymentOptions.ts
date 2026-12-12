import type { PaymentMethod, PaymentOption, Quote } from '../../types/checkout'

/**
 * The payment methods to render for a quote. Cash on delivery is listed as the server sends it (disabled with its reason
 * when `cod.enabled` is off or the total is above the COD limit). Online payment appears ONLY when the server lists it,
 * it is available and the site config says online payments are enabled (`payments.online.enabled`).
 */
export function paymentChoices(quote: Pick<Quote, 'paymentOptions'> | null, onlineEnabled: boolean): PaymentOption[] {
  if (!quote) return []
  return quote.paymentOptions.filter((o) => (o.method === 'ONLINE' ? onlineEnabled && o.available : true))
}

/** The method to keep selected: the current one when it can be used, else the first available, else the current one. */
export function resolveMethod(choices: PaymentOption[], current: PaymentMethod): PaymentMethod {
  if (choices.some((c) => c.method === current && c.available)) return current
  return choices.find((c) => c.available)?.method ?? current
}

/** The reason text to show when nothing can be paid with (the COD reason when COD is the only listed method). */
export function unavailableReason(choices: PaymentOption[]): string | null {
  if (choices.length === 0 || choices.some((c) => c.available)) return null
  return choices.find((c) => c.reasonMessage)?.reasonMessage ?? 'No payment method is available for this order right now.'
}

import { api, request } from '../../api/client'
import type { Address, AddressInput, CheckoutRequest, Order, Quote, QuoteRequest } from '../../types/checkout'

/**
 * Checkout endpoints (docs/api/orders.md) and the address endpoints checkout needs (docs/api/auth.md).
 * The client never sends prices, items or a coupon: those are the server-side cart.
 */
export const checkoutApi = {
  /** Server totals for the current cart. Never fails because of the cart content: problems come back as `blockers`. */
  quote: (body: QuoteRequest, signal?: AbortSignal) => request<Quote>({ method: 'POST', url: '/checkout/quote', data: body, signal }),
  /**
   * Places the order. `idempotencyKey` is sent as the `Idempotency-Key` header: a repeat with the same key returns the
   * first order (HTTP 200) instead of creating a second one (HTTP 201 for the original call).
   */
  placeOrder: (body: CheckoutRequest, idempotencyKey: string) =>
    request<Order>({ method: 'POST', url: '/checkout', data: body, headers: { 'Idempotency-Key': idempotencyKey } }),
  order: (orderNumber: string, signal?: AbortSignal) => api.get<Order>(`/orders/${encodeURIComponent(orderNumber)}`, undefined, signal),
}

export const addressApi = {
  list: (signal?: AbortSignal) => api.get<Address[]>('/me/addresses', undefined, signal),
  create: (input: AddressInput) => api.post<Address>('/me/addresses', input),
}

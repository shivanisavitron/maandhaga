import { errorCode, errorMessage } from '../../api/errors'
import type { AdminOrder, OrderStatus, ShipmentInput } from './types'

/** Every status the filter offers, in lifecycle order. */
export const ORDER_STATUSES: OrderStatus[] = [
  'PENDING_PAYMENT',
  'PLACED',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED',
  'REFUNDED',
  'PAYMENT_FAILED',
  'EXPIRED',
]

/** Statuses with their own control: SHIPPED needs a shipment, CANCELLED needs a reason. */
const DEDICATED: OrderStatus[] = ['SHIPPED', 'CANCELLED']

export interface OrderActionPlan {
  /** Plain status changes (PATCH /status), already limited to what the status machine allows now. */
  statusOptions: OrderStatus[]
  canConfirmCod: boolean
  canShip: boolean
  canCancel: boolean
  any: boolean
}

/** Which controls to show, derived only from what the server says is legal (`allowedNextStatuses`). */
export function planActions(detail: Pick<AdminOrder, 'allowedNextStatuses' | 'order'>): OrderActionPlan {
  const allowed = detail.allowedNextStatuses ?? []
  const canConfirmCod = detail.order.status === 'PLACED' && detail.order.paymentMethod === 'COD' && allowed.includes('CONFIRMED')
  const statusOptions = allowed.filter((s) => !DEDICATED.includes(s) && !(canConfirmCod && s === 'CONFIRMED'))
  const canShip = allowed.includes('SHIPPED')
  const canCancel = allowed.includes('CANCELLED')
  return { statusOptions, canConfirmCod, canShip, canCancel, any: statusOptions.length > 0 || canConfirmCod || canShip || canCancel }
}

/** Codes after which the order on screen is probably out of date, so it is reloaded. */
const STALE_CODES = ['CONCURRENT_UPDATE', 'INVALID_STATUS_TRANSITION', 'SHIPMENT_REQUIRED', 'STATUS_NOT_SETTABLE', 'NOT_A_COD_ORDER']

export interface OrderActionError {
  message: string
  /** True when the order should be reloaded because it changed under the admin's feet. */
  stale: boolean
}

export function describeOrderError(error: unknown): OrderActionError {
  const code = errorCode(error)
  if (code === 'CONCURRENT_UPDATE') {
    return { message: 'Someone else changed this order at the same moment, so nothing was saved. The latest version has been loaded; check it and try again.', stale: true }
  }
  if (code && STALE_CODES.includes(code)) {
    return { message: `${errorMessage(error)} The order has been reloaded so you can see its current status.`, stale: true }
  }
  return { message: errorMessage(error), stale: false }
}

export interface ShipmentErrors {
  courier?: string
  trackingNumber?: string
  trackingUrl?: string
}

export interface ShipmentDraft {
  courier: string
  trackingNumber: string
  trackingUrl: string
}

export function validateShipment(input: ShipmentDraft): ShipmentErrors {
  const errors: ShipmentErrors = {}
  const courier = input.courier.trim()
  if (!courier) errors.courier = 'Enter the courier name.'
  else if (courier.length > 100) errors.courier = 'Courier must be at most 100 characters.'
  if (input.trackingNumber.trim().length > 100) errors.trackingNumber = 'Tracking number must be at most 100 characters.'
  const url = input.trackingUrl.trim()
  if (url) {
    if (url.length > 500) errors.trackingUrl = 'Tracking link must be at most 500 characters.'
    else if (!/^https?:\/\/\S+$/i.test(url)) errors.trackingUrl = 'Enter a full link starting with http:// or https://.'
  }
  return errors
}

export function shipmentRequest(input: ShipmentDraft): ShipmentInput {
  const out: ShipmentInput = { courier: input.courier.trim() }
  if (input.trackingNumber.trim()) out.trackingNumber = input.trackingNumber.trim()
  if (input.trackingUrl.trim()) out.trackingUrl = input.trackingUrl.trim()
  return out
}

/** Why a date range cannot be searched, or null. Both values are `yyyy-MM-dd` (they sort as text). */
export function dateRangeError(from: string, to: string): string | null {
  if (from && to && to < from) return 'The end date must not be before the start date.'
  return null
}

export function paymentMethodLabel(method: string): string {
  return method === 'COD' ? 'Cash on delivery' : 'Online'
}

/** The payment status is not meaningful for a cancelled order (nothing was ever collected). */
export function showPaymentStatus(orderStatus: string): boolean {
  return orderStatus !== 'CANCELLED'
}

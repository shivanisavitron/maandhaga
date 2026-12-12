import type { PageResponse } from '../types/api'
import type { OrderDetail, OrderSummary, Tracking } from '../features/orders/types'
import type { ReturnOptions, ReturnRequest } from '../features/returns/types'
import { orderOf } from './commerceFixtures'

export const ORDER_NUMBER = 'MD-20261120-48213'

export function orderDetail(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return { ...orderOf({ orderNumber: ORDER_NUMBER }), ...overrides }
}

export function orderSummary(n: number, overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: 300 + n,
    orderNumber: `MD-20261120-${String(10000 + n)}`,
    status: 'PLACED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_PENDING',
    total: 1148,
    itemCount: 2,
    preview: [{ productName: `Jaipur Kurti ${n}`, size: 'M', color: 'Red', imageUrl: '/placeholders/product-1.svg', quantity: 2 }],
    placedAt: '2026-11-20T17:31:09.749Z',
    canCancel: true,
    ...overrides,
  }
}

export function pageOf<T>(items: T[], extra: Partial<PageResponse<T>> = {}): PageResponse<T> {
  const size = extra.size ?? 10
  const totalItems = extra.totalItems ?? items.length
  return { items, page: 0, size, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / size)), ...extra }
}

export function trackingOf(overrides: Partial<Tracking> = {}): Tracking {
  return {
    orderNumber: ORDER_NUMBER,
    status: 'SHIPPED',
    paymentStatus: 'COD_PENDING',
    placedAt: '2026-11-20T17:31:09.749Z',
    history: [
      { toStatus: 'PLACED', note: 'Order placed (Cash on Delivery)', at: '2026-11-20T17:31:09.749Z' },
      { fromStatus: 'PLACED', toStatus: 'CONFIRMED', note: 'Cash on delivery order confirmed', at: '2026-11-20T18:00:00.000Z' },
      { fromStatus: 'PROCESSING', toStatus: 'SHIPPED', note: 'Shipped via Delhivery (tracking DL998877)', at: '2026-11-21T08:00:00.000Z' },
    ],
    shipment: { id: 9, courier: 'Delhivery', trackingNumber: 'DL998877', trackingUrl: 'https://track.example/DL998877', status: 'SHIPPED', shippedAt: '2026-11-21T08:00:00.000Z' },
    ...overrides,
  }
}

export const REASONS = [
  { code: 'WRONG_SIZE', label: 'Size or fit is not right' },
  { code: 'DAMAGED_OR_DEFECTIVE', label: 'Damaged or defective' },
  { code: 'OTHER', label: 'Something else' },
]

export function returnOptions(overrides: Partial<ReturnOptions> = {}): ReturnOptions {
  return {
    orderNumber: ORDER_NUMBER,
    orderStatus: 'DELIVERED',
    eligible: true,
    windowDays: 7,
    returnableUntil: '2026-11-30T18:30:00.000Z',
    items: [
      { orderItemId: 611, productName: 'Block Print Kurti 1', size: 'M', color: 'Red', imageUrl: '/placeholders/product-1.svg', unitPrice: 999, orderedQuantity: 3, returnableQuantity: 3, hasOpenRequest: false },
      { orderItemId: 612, productName: 'Chanderi Dupatta', color: 'Teal', unitPrice: 799, orderedQuantity: 1, returnableQuantity: 0, hasOpenRequest: true },
    ],
    reasons: REASONS,
    ...overrides,
  }
}

export function returnRequest(id: number, overrides: Partial<ReturnRequest> = {}): ReturnRequest {
  return {
    id,
    orderId: 301,
    orderNumber: ORDER_NUMBER,
    orderItemId: 611,
    productName: 'Block Print Kurti 1',
    sku: 'KUR-1-M-RED',
    size: 'M',
    color: 'Red',
    imageUrl: '/placeholders/product-1.svg',
    unitPrice: 999,
    quantity: 1,
    type: 'RETURN',
    reason: 'WRONG_SIZE',
    reasonLabel: 'Size or fit is not right',
    status: 'REQUESTED',
    refunds: [],
    createdAt: '2026-11-26T09:00:00.000Z',
    updatedAt: '2026-11-26T09:00:00.000Z',
    ...overrides,
  }
}

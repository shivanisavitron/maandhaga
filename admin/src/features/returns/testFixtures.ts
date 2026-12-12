import type { AdminReturn } from './types'

/** Test data shaped like docs/api/returns.md. Only imported by tests. */
export function adminReturn(over: Partial<AdminReturn> = {}): AdminReturn {
  return {
    id: 14,
    orderId: 301,
    orderNumber: 'MD-20261120-48213',
    orderStatus: 'RETURN_REQUESTED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_COLLECTED',
    orderTotal: 1148,
    deliveredAt: '2026-11-23T10:00:00.000Z',
    customerId: 7,
    customerName: 'Asha Rao',
    customerEmail: 'asha@example.com',
    customerPhone: '9876543210',
    orderItemId: 611,
    productName: 'Jaipur Block Print Cotton Kurti',
    sku: 'KUR-A1B2C3-M-RED',
    size: 'M',
    color: 'Red',
    imageUrl: '/placeholders/product-1.svg',
    unitPrice: 1000,
    orderedQuantity: 3,
    quantity: 1,
    type: 'RETURN',
    reason: 'WRONG_SIZE',
    reasonLabel: 'Size or fit is not right',
    comments: 'Runs small',
    status: 'REQUESTED',
    allowedActions: ['APPROVE', 'REJECT'],
    refunds: [],
    createdAt: '2026-11-26T09:00:00.000Z',
    updatedAt: '2026-11-26T09:00:00.000Z',
    ...over,
  }
}

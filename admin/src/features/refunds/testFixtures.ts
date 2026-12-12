import type { Refund } from './types'

/** Test data shaped like docs/api/returns.md. Only imported by tests. */
export function refund(over: Partial<Refund> = {}): Refund {
  return {
    id: 5,
    orderId: 301,
    orderNumber: 'MD-20261120-48213',
    customerName: 'Asha Rao',
    customerEmail: 'asha@example.com',
    paymentId: 31,
    paymentProvider: 'COD',
    paymentStatus: 'REFUND_PENDING',
    paymentAmount: 1148,
    refundableRemaining: 148,
    returnId: 14,
    amount: 1000,
    status: 'REQUESTED',
    offline: true,
    reason: 'Return #14',
    actorUserId: 2,
    actorName: 'Store Admin',
    allowedStatuses: ['APPROVED', 'FAILED'],
    createdAt: '2026-11-27T09:00:00.000Z',
    updatedAt: '2026-11-27T09:00:00.000Z',
    ...over,
  }
}

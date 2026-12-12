import type { AdminOrder, AdminOrderRow, Order } from './types'

/** Test data shaped like docs/api/orders.md. Only imported by tests. */
export function orderRow(over: Partial<AdminOrderRow> = {}): AdminOrderRow {
  return {
    id: 301,
    orderNumber: 'MD-20261120-48213',
    status: 'PLACED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_PENDING',
    total: 1148,
    itemCount: 2,
    customerName: 'Asha Rao',
    customerEmail: 'asha@example.com',
    customerPhone: '9876543210',
    placedAt: '2026-11-20T17:31:09.749Z',
    ...over,
  }
}

export function order(over: Partial<Order> = {}): Order {
  return {
    id: 301,
    orderNumber: 'MD-20261120-48213',
    status: 'PLACED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_PENDING',
    subtotal: 1000,
    discount: 100,
    shipping: 99,
    codFee: 49,
    taxIncluded: 47.62,
    total: 1048,
    couponCode: 'WELCOME10',
    itemCount: 2,
    items: [
      {
        id: 611,
        variantId: 213,
        productId: 12,
        productName: 'Jaipur Block Print Cotton Kurti',
        sku: 'KUR-A1B2C3-M-RED',
        size: 'M',
        color: 'Red',
        imageUrl: '/placeholders/product-1.svg',
        unitPrice: 500,
        mrp: 750,
        quantity: 2,
        lineTotal: 1000,
      },
    ],
    shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', line2: 'Flat 4', landmark: 'Near the park', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' },
    customerEmail: 'asha@example.com',
    customerPhone: '9876543210',
    customerNote: 'Please call before delivery',
    placedAt: '2026-11-20T17:31:09.749Z',
    ...over,
  }
}

export function adminOrder(over: { order?: Partial<Order> } & Partial<Omit<AdminOrder, 'order'>> = {}): AdminOrder {
  const { order: orderOver, ...rest } = over
  return {
    order: order(orderOver),
    customer: { id: 7, name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210' },
    payment: { id: 31, provider: 'COD', method: 'cod', amount: 1048, currency: 'INR', status: 'COD_PENDING' },
    history: [{ id: 1, toStatus: 'PLACED', note: 'Order placed (Cash on Delivery)', actorUserId: 7, actorName: 'Asha Rao', at: '2026-11-20T17:31:09.749Z' }],
    shipments: [],
    allowedNextStatuses: ['CONFIRMED', 'CANCELLED'],
    ...rest,
  }
}

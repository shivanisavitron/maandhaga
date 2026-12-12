import type { Cart, CartItem, CartSummary } from '../types/cart'
import type { Address, Order, PaymentOption, Quote } from '../types/checkout'

export function cartItem(id: number, overrides: Partial<CartItem> = {}): CartItem {
  return {
    id,
    variantId: 200 + id,
    productId: 10 + id,
    productName: `Block Print Kurti ${id}`,
    slug: `block-print-kurti-${id}`,
    imageUrl: `/placeholders/product-${id}.svg`,
    sku: `KUR-${id}-M-RED`,
    size: 'M',
    color: 'Red',
    quantity: 2,
    unitPrice: 999,
    mrp: 1499,
    lineTotal: 1998,
    stockStatus: 'IN_STOCK',
    maxQuantity: 10,
    purchasable: true,
    warnings: [],
    ...overrides,
  }
}

export function cartSummary(overrides: Partial<CartSummary> = {}): CartSummary {
  return {
    subtotal: 1998,
    discount: 0,
    shipping: 99,
    codFee: 0,
    taxIncluded: 95.14,
    total: 2097,
    freeShippingThreshold: 1999,
    amountToFreeShipping: 1,
    hasIssues: false,
    ...overrides,
  }
}

export function cartOf(items: CartItem[], summary: Partial<CartSummary> = {}): Cart {
  return {
    id: 41,
    items,
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    summary: cartSummary(summary),
  }
}

export function emptyCart(): Cart {
  return { items: [], itemCount: 0, summary: cartSummary({ subtotal: 0, shipping: 0, total: 0, taxIncluded: 0, amountToFreeShipping: 0 }) }
}

export function address(id: number, overrides: Partial<Address> = {}): Address {
  return {
    id,
    fullName: 'Asha Verma',
    phone: '9876543210',
    line1: '12 MG Road',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302001',
    type: 'HOME',
    isDefault: id === 1,
    ...overrides,
  }
}

export const codOption: PaymentOption = { method: 'COD', label: 'Cash on Delivery', available: true, fee: 49, maxOrderAmount: 10000 }

export function quoteOf(overrides: Partial<Quote> = {}): Quote {
  return {
    items: [
      {
        variantId: 201,
        productId: 11,
        productName: 'Block Print Kurti 1',
        productSlug: 'block-print-kurti-1',
        sku: 'KUR-1-M-RED',
        size: 'M',
        color: 'Red',
        imageUrl: '/placeholders/product-1.svg',
        unitPrice: 999,
        mrp: 1499,
        quantity: 2,
        lineTotal: 1998,
        purchasable: true,
        warnings: [],
      },
    ],
    itemCount: 2,
    subtotal: 1998,
    discount: 0,
    shipping: 99,
    codFee: 49,
    taxIncluded: 99.9,
    total: 2146,
    paymentMethod: 'COD',
    freeShippingThreshold: 1999,
    amountToFreeShipping: 1,
    hasIssues: false,
    canPlaceOrder: true,
    blockers: [],
    paymentOptions: [codOption],
    ...overrides,
  }
}

export function orderOf(overrides: Partial<Order> = {}): Order {
  return {
    id: 301,
    orderNumber: 'MD-20261120-48213',
    status: 'PLACED',
    paymentMethod: 'COD',
    paymentStatus: 'COD_PENDING',
    subtotal: 1998,
    discount: 0,
    shipping: 99,
    codFee: 49,
    taxIncluded: 99.9,
    total: 2146,
    itemCount: 2,
    items: [
      {
        id: 611,
        variantId: 201,
        productId: 11,
        productName: 'Block Print Kurti 1',
        productSlug: 'block-print-kurti-1',
        sku: 'KUR-1-M-RED',
        size: 'M',
        color: 'Red',
        imageUrl: '/placeholders/product-1.svg',
        unitPrice: 999,
        mrp: 1499,
        quantity: 2,
        lineTotal: 1998,
      },
    ],
    shippingAddress: { fullName: 'Asha Verma', phone: '9876543210', line1: '12 MG Road', city: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
    customerEmail: 'asha@example.com',
    customerPhone: '9876543210',
    placedAt: '2026-11-20T17:31:09.749Z',
    canCancel: true,
    ...overrides,
  }
}

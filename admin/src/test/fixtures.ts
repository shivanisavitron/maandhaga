import { HttpResponse, http } from 'msw'
import type { AdminProduct, AdminProductListItem, Category, InventoryRow, MediaAsset, ProductColor, ProductSize } from '../types/catalog'
import { API, ok } from './utils'

export const categories: Category[] = [
  { id: 1, name: 'Kurtis', slug: 'kurtis', sortOrder: 10, active: true, showOnHome: true, productCount: 3, children: [] },
  { id: 2, name: 'Anarkali', slug: 'anarkali', parentId: 1, sortOrder: 10, active: true, showOnHome: false, productCount: 1, children: [] },
  { id: 3, name: 'Sarees', slug: 'sarees', sortOrder: 20, active: false, showOnHome: false, productCount: 0, children: [] },
]

export const sizes: ProductSize[] = [
  { id: 1, label: 'M', sortOrder: 10 },
  { id: 2, label: 'L', sortOrder: 20 },
]

export const colors: ProductColor[] = [
  { id: 10, name: 'Red', hexCode: '#C0392B' },
  { id: 11, name: 'Blue', hexCode: '#1F4E9C' },
]

export function product(overrides: Partial<AdminProduct> = {}): AdminProduct {
  return {
    id: 5,
    name: 'Aurora Kurti',
    slug: 'aurora-kurti',
    skuBase: 'MD-KUR-89VP6M',
    description: 'A soft cotton kurti.',
    fabric: 'Cotton',
    careInstructions: 'Hand wash',
    categoryId: 1,
    categoryName: 'Kurtis',
    mrp: 2000,
    salePrice: 1500,
    discountPct: 25,
    status: 'DRAFT',
    featured: false,
    festive: false,
    newArrival: true,
    soldCount: 0,
    reviewCount: 0,
    version: 3,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-02T10:00:00Z',
    images: [
      { id: 31, url: '/placeholders/product-1.svg', altText: 'front', sortOrder: 0, primary: true },
      { id: 32, url: '/placeholders/product-2.svg', altText: 'back', sortOrder: 1, primary: false },
    ],
    variants: [
      { id: 55, sku: 'MD-KUR-89VP6M-M-RED', sizeId: 1, sizeLabel: 'M', colorId: 10, colorName: 'Red', colorHex: '#C0392B', active: true, onHand: 12, reserved: 2, available: 10 },
    ],
    ...overrides,
  }
}

export function listItem(overrides: Partial<AdminProductListItem> = {}): AdminProductListItem {
  return {
    id: 5,
    name: 'Aurora Kurti',
    slug: 'aurora-kurti',
    skuBase: 'MD-KUR-89VP6M',
    categoryId: 1,
    categoryName: 'Kurtis',
    mrp: 2000,
    salePrice: 1500,
    discountPct: 25,
    status: 'ACTIVE',
    imageUrl: '/placeholders/product-1.svg',
    variantCount: 2,
    totalAvailable: 14,
    soldCount: 4,
    featured: true,
    festive: false,
    newArrival: false,
    updatedAt: '2026-11-02T10:00:00Z',
    ...overrides,
  }
}

export function inventoryRow(overrides: Partial<InventoryRow> = {}): InventoryRow {
  return {
    variantId: 55,
    productId: 5,
    productName: 'Aurora Kurti',
    sku: 'MD-KUR-89VP6M-M-RED',
    sizeLabel: 'M',
    colorName: 'Red',
    onHand: 12,
    reserved: 2,
    available: 10,
    effectiveThreshold: 5,
    lowStock: false,
    variantActive: true,
    updatedAt: '2026-11-02T10:00:00Z',
    ...overrides,
  }
}

export function asset(overrides: Partial<MediaAsset> = {}): MediaAsset {
  return {
    id: 9,
    url: '/media/library/ab12.png',
    storage: 'LOCAL',
    originalFilename: 'lib.png',
    contentType: 'image/png',
    sizeBytes: 2048,
    width: 800,
    height: 1000,
    createdAt: '2026-11-02T10:00:00Z',
    ...overrides,
  }
}

/** Handlers for the three reference lists every product screen loads. */
export const referenceHandlers = [
  http.get(`${API}/admin/categories`, () => ok(categories)),
  http.get(`${API}/admin/sizes`, () => ok(sizes)),
  http.get(`${API}/admin/colors`, () => ok(colors)),
]

export { HttpResponse }

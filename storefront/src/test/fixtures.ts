import { HttpResponse } from 'msw'
import type { AuthResponse, Role, UserDto } from '../types/api'
import type { Banner, CategoryNode, ProductCardData, ProductDetail, ProductVariant } from '../types/catalog'
import type { SiteConfig } from '../types/site'

export const API = '/api/v1'

export function envelope<T>(data: T) {
  return { success: true, data, error: null, timestamp: new Date().toISOString() }
}

export function ok<T>(data: T, status = 200) {
  return HttpResponse.json(envelope(data), { status })
}

export function fail(status: number, code: string, message: string, fieldErrors: { field: string; message: string }[] = []) {
  return HttpResponse.json({ success: false, data: null, error: { code, message, fieldErrors }, timestamp: new Date().toISOString() }, { status })
}

export function page<T>(items: T[], extra: Partial<{ page: number; size: number; totalItems: number; totalPages: number }> = {}) {
  const size = extra.size ?? 12
  const totalItems = extra.totalItems ?? items.length
  return { items, page: extra.page ?? 0, size, totalItems, totalPages: extra.totalPages ?? Math.max(1, Math.ceil(totalItems / size)) }
}

export function user(overrides: Partial<UserDto> = {}): UserDto {
  return { id: 1, name: 'Asha Verma', email: 'asha@example.com', roles: ['CUSTOMER'], emailVerified: false, createdAt: '2026-11-01T00:00:00Z', ...overrides }
}

export function authResponse(role: Role = 'CUSTOMER'): AuthResponse {
  return { accessToken: 'token-1', tokenType: 'Bearer', expiresIn: 900, user: user({ roles: [role] }) }
}

export function siteConfig(overrides: Partial<SiteConfig> = {}): SiteConfig {
  return {
    brand: { name: 'MAANDHAGA', tagline: 'Elegance Woven in Tradition.', logoUrl: '/placeholders/logo.svg', faviconUrl: '/placeholders/favicon.svg' },
    theme: { colors: { white: '#FFFFFF', beige: '#F5F0E8', nude: '#D8C3B0', charcoal: '#252525', muted: '#777777' } },
    announcement: { enabled: true, text: 'Free shipping on orders above Rs 1,999', link: '/shop' },
    menus: {
      HEADER: [
        { label: 'Shop', url: '/shop', openInNewTab: false },
        { label: 'Sarees', url: '/shop?category=sarees', openInNewTab: false },
      ],
      FOOTER_SHOP: [{ label: 'All Products', url: '/shop', openInNewTab: false }],
      FOOTER_HELP: [{ label: 'Shipping Policy', url: '/pages/shipping-policy', openInNewTab: false }],
      FOOTER_COMPANY: [{ label: 'About Us', url: '/pages/about', openInNewTab: false }],
      SOCIAL: [],
    },
    contact: { email: 'hello@maandhaga.example', phone: '+91 98765 43210', address: '12 MG Road, Jaipur' },
    social: { instagram: 'https://instagram.com/maandhaga', facebook: '', pinterest: '', youtube: '', whatsapp: '' },
    seo: { defaultTitle: 'MAANDHAGA', defaultDescription: 'Timeless Indian ethnic wear.' },
    newsletter: { title: 'Join the MAANDHAGA circle', subtitle: 'Be the first to know about new arrivals.' },
    business: {
      cod: { enabled: true, fee: 49, maxOrderAmount: 10000 },
      shipping: { freeThreshold: 1999, flatRate: 99 },
      payments: { onlineEnabled: false },
      tax: { pricesInclusive: true, gstRatePercent: 5 },
      returns: { windowDays: 7 },
    },
    ...overrides,
  }
}

export function productCard(id: number, overrides: Partial<ProductCardData> = {}): ProductCardData {
  return {
    id,
    slug: `kurti-${id}`,
    name: `Test Kurti ${id}`,
    categoryName: 'Kurtis',
    categorySlug: 'kurtis',
    price: 999,
    mrp: 1499,
    discountPct: 33.36,
    imageUrl: `/placeholders/product-${id}.svg`,
    colors: [{ id: 10, name: 'Mustard', hexCode: '#D4A017' }],
    inStock: true,
    avgRating: 4.5,
    reviewCount: 2,
    ...overrides,
  }
}

export function banner(id: number, overrides: Partial<Banner> = {}): Banner {
  return {
    id,
    placement: 'HERO',
    title: `Banner ${id}`,
    subtitle: 'Discover timeless Indian ethnic wear.',
    cta1Label: 'Shop Now',
    cta1Url: '/shop',
    cta2Label: 'Explore Collection',
    cta2Url: '/shop?sort=newest',
    imageUrl: `/placeholders/hero-${id}.svg`,
    textPosition: 'LEFT',
    ...overrides,
  }
}

export function category(id: number, name: string, overrides: Partial<CategoryNode> = {}): CategoryNode {
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    imageUrl: `/placeholders/category-${id}.svg`,
    sortOrder: id * 10,
    active: true,
    showOnHome: true,
    productCount: 3,
    children: [],
    ...overrides,
  }
}

export function variant(id: number, sizeLabel: string, colorId: number, colorName: string, overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id,
    sku: `MD-KUR-${sizeLabel}-${colorName.toUpperCase()}`,
    sizeId: sizeLabel.charCodeAt(0),
    sizeLabel,
    colorId,
    colorName,
    colorHex: colorId === 10 ? '#D4A017' : '#2A7F80',
    price: 999,
    mrp: 1499,
    discountPct: 33.36,
    inStock: true,
    availableQty: 10,
    lowStock: false,
    ...overrides,
  }
}

/** Two colours (Mustard, Teal) x sizes M, L: Teal-L is out of stock. */
export function productDetail(overrides: Partial<ProductDetail> = {}): ProductDetail {
  return {
    id: 12,
    slug: 'jaipur-kurti',
    name: 'Jaipur Block Print Cotton Kurti',
    sku: 'MD-KUR-7K3QX9',
    description: 'A breezy block print kurti.',
    fabric: 'Pure cotton',
    careInstructions: 'Machine wash cold.',
    category: { id: 1, name: 'Kurtis', slug: 'kurtis' },
    price: 999,
    mrp: 1499,
    discountPct: 33.36,
    inStock: true,
    avgRating: 4.5,
    reviewCount: 2,
    images: [
      { id: 1, url: '/placeholders/product-1.svg', altText: 'front', primary: true, sortOrder: 0 },
      { id: 2, url: '/placeholders/product-2.svg', altText: 'teal view', colorId: 15, primary: false, sortOrder: 1 },
      { id: 3, url: '/placeholders/product-3.svg', altText: 'mustard view', colorId: 10, primary: false, sortOrder: 2 },
    ],
    sizes: [
      { id: 3, label: 'M', inStock: true },
      { id: 4, label: 'L', inStock: true },
    ],
    colors: [
      { id: 10, name: 'Mustard', hexCode: '#D4A017', inStock: true },
      { id: 15, name: 'Teal', hexCode: '#2A7F80', inStock: true },
    ],
    variants: [
      variant(55, 'M', 10, 'Mustard'),
      variant(56, 'L', 10, 'Mustard'),
      variant(57, 'M', 15, 'Teal', { lowStock: true, availableQty: 2 }),
      variant(58, 'L', 15, 'Teal', { inStock: false, availableQty: 0 }),
    ],
    ...overrides,
  }
}

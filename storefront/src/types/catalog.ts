/** Catalog DTOs (docs/api/catalog.md). */

export interface ColorSwatch {
  id: number
  name: string
  hexCode: string
}

export interface ProductCardData {
  id: number
  slug: string
  name: string
  categoryName?: string
  categorySlug?: string
  price: number
  mrp: number
  discountPct?: number
  imageUrl?: string
  hoverImageUrl?: string
  colors: ColorSwatch[]
  inStock: boolean
  featured?: boolean
  newArrival?: boolean
  festive?: boolean
  avgRating?: number
  reviewCount?: number
}

export interface CategoryNode {
  id: number
  name: string
  slug: string
  parentId?: number
  imageUrl?: string
  description?: string
  sortOrder: number
  active: boolean
  showOnHome: boolean
  productCount: number
  children: CategoryNode[]
}

export interface SizeOption {
  id: number
  label: string
  sortOrder: number
}

export interface ColorOption {
  id: number
  name: string
  hexCode: string
}

export interface ProductFilterOptions {
  sizes: SizeOption[]
  colors: ColorOption[]
  minPrice?: number
  maxPrice?: number
}

export interface ProductSuggestion {
  name: string
  slug: string
  imageUrl?: string
  price: number
  categoryName?: string
}

export interface ProductImage {
  id: number
  url: string
  altText?: string
  colorId?: number
  primary: boolean
  sortOrder: number
}

export interface ProductSize {
  id: number
  label: string
  inStock: boolean
}

export interface ProductColor {
  id: number
  name: string
  hexCode: string
  inStock: boolean
}

export interface ProductVariant {
  id: number
  sku: string
  sizeId: number
  sizeLabel: string
  colorId: number
  colorName: string
  colorHex: string
  price: number
  mrp: number
  discountPct?: number
  inStock: boolean
  availableQty: number
  lowStock: boolean
}

export interface ProductDetail {
  id: number
  slug: string
  name: string
  sku: string
  description?: string
  fabric?: string
  careInstructions?: string
  category?: { id: number; name: string; slug: string }
  price: number
  mrp: number
  discountPct?: number
  inStock: boolean
  featured?: boolean
  newArrival?: boolean
  festive?: boolean
  avgRating?: number
  reviewCount?: number
  images: ProductImage[]
  sizes: ProductSize[]
  colors: ProductColor[]
  variants: ProductVariant[]
}

export interface Review {
  id: number
  rating: number
  title?: string
  body?: string
  reviewerName: string
  verifiedPurchase: boolean
  status: string
  createdAt: string
}

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'popular'

/** Query of GET /products. NOTE: `size` is the size-label filter, the page size is `limit`; `page` is 0-based. */
export interface ProductQuery {
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  size?: string[]
  color?: string[]
  inStock?: boolean
  sort?: ProductSort
  page?: number
  limit?: number
}

// ---- GET /home --------------------------------------------------------------------------------------------------

export interface Banner {
  id: number
  placement: 'HERO' | 'FESTIVE' | 'PROMO'
  title?: string
  subtitle?: string
  cta1Label?: string
  cta1Url?: string
  cta2Label?: string
  cta2Url?: string
  imageUrl: string
  mobileImageUrl?: string
  textPosition?: 'LEFT' | 'CENTER' | 'RIGHT'
}

export interface Collection {
  id: number
  name: string
  slug: string
  description?: string
  imageUrl?: string
  products: ProductCardData[]
}

export interface Testimonial {
  id: number
  customerName: string
  location?: string
  quote: string
  rating?: number
  avatarUrl?: string
}

export interface FestiveData {
  banners: Banner[]
  products: ProductCardData[]
}

/**
 * One homepage section. `data` depends on `key` (see docs/api/catalog.md); the page casts it per key, unknown keys
 * are ignored. Known shapes: categories CategoryNode[], new_arrivals/best_sellers ProductCardData[],
 * collections Collection[], festive FestiveData, testimonials Testimonial[], newsletter {}.
 */
export interface HomeSection {
  key: string
  title?: string
  subtitle?: string
  sortOrder: number
  config: Record<string, unknown>
  data: unknown
}

export interface HomeData {
  heroBanners: Banner[]
  festiveBanners: Banner[]
  promoBanners: Banner[]
  sections: HomeSection[]
}

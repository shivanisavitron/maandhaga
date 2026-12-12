/** Catalog / inventory / media contract types (docs/api/catalog.md and the admin DTO records). Null fields are omitted by the API. */

export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED'

export interface AdminProductListItem {
  id: number
  name: string
  slug: string
  skuBase: string
  categoryId?: number
  categoryName?: string
  mrp: number
  salePrice: number
  discountPct: number
  status: ProductStatus
  imageUrl?: string
  variantCount: number
  totalAvailable: number
  soldCount: number
  featured: boolean
  festive: boolean
  newArrival: boolean
  updatedAt: string
}

export interface ProductImage {
  id: number
  url: string
  altText?: string
  colorId?: number
  mediaAssetId?: number
  sortOrder: number
  primary: boolean
}

export interface ProductVariant {
  id: number
  sku: string
  sizeId: number
  sizeLabel: string
  colorId: number
  colorName: string
  colorHex?: string
  priceOverride?: number
  active: boolean
  onHand: number
  reserved: number
  available: number
  lowStockThreshold?: number
}

export interface AdminProduct {
  id: number
  name: string
  slug: string
  skuBase: string
  description?: string
  fabric?: string
  careInstructions?: string
  categoryId: number
  categoryName?: string
  mrp: number
  salePrice: number
  discountPct: number
  status: ProductStatus
  featured: boolean
  festive: boolean
  newArrival: boolean
  soldCount: number
  avgRating?: number
  reviewCount: number
  version: number
  createdAt: string
  updatedAt: string
  images: ProductImage[]
  variants: ProductVariant[]
}

export interface VariantInput {
  sizeId: number
  colorId: number
  sku?: string | null
  priceOverride?: number | null
  active?: boolean
  initialStock?: number | null
  lowStockThreshold?: number | null
}

export interface ProductInput {
  name: string
  slug?: string | null
  description?: string | null
  fabric?: string | null
  careInstructions?: string | null
  categoryId: number
  mrp: number
  salePrice: number
  status: ProductStatus
  featured: boolean
  festive: boolean
  newArrival: boolean
}

export interface ProductCreateInput extends ProductInput {
  skuBase?: string | null
  variants: VariantInput[]
}

export interface ProductUpdateInput extends ProductInput {
  version?: number
}

export interface DeleteResult {
  id: number
  deleted: boolean
  archived: boolean
}

export interface ProductListParams {
  q?: string
  status?: ProductStatus | ''
  categoryId?: number | ''
  page: number
  size: number
}

export interface Category {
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
  children: Category[]
}

export interface CategoryInput {
  name: string
  slug?: string | null
  parentId?: number | null
  imageUrl?: string | null
  description?: string | null
  sortOrder?: number | null
  active: boolean
  showOnHome: boolean
}

export interface ProductSize {
  id: number
  label: string
  sortOrder: number
}

export interface SizeInput {
  label: string
  sortOrder?: number | null
}

export interface ProductColor {
  id: number
  name: string
  hexCode: string
}

export interface ColorInput {
  name: string
  hexCode: string
}

export interface InventoryRow {
  variantId: number
  productId: number
  productName: string
  sku: string
  sizeLabel: string
  colorName: string
  onHand: number
  reserved: number
  available: number
  lowStockThreshold?: number
  effectiveThreshold: number
  lowStock: boolean
  variantActive: boolean
  updatedAt: string
}

export type MovementType = 'RESERVE' | 'RELEASE' | 'COMMIT' | 'RESTOCK' | 'ADJUST'

export interface InventoryMovement {
  id: number
  variantId: number
  type: MovementType
  quantity: number
  reference?: string
  note?: string
  actorUserId?: number
  createdAt: string
}

export interface MediaAsset {
  id: number
  url: string
  storage: 'LOCAL' | 'CLOUDINARY'
  originalFilename?: string
  contentType?: string
  sizeBytes?: number
  width?: number
  height?: number
  altText?: string
  createdAt: string
}

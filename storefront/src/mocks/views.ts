/** Builders of the catalogue DTOs (docs/api/catalog.md) from the static catalogue plus live stock. */
import type { CategoryNode, ProductCardData, ProductDetail, ProductVariant } from '../types/catalog'
import { CATEGORIES, COLORS, PRODUCTS, SIZES, discountPct, ratingOf, type CatalogProduct, type CatalogVariant } from './catalogData'
import { BUSINESS } from './pricing'

export type Stock = Record<number, number>

export const availableOf = (stock: Stock, variantId: number) => Math.max(0, stock[variantId] ?? 0)
export const priceOf = (p: CatalogProduct, v: CatalogVariant) => v.priceOverride ?? p.salePrice
export const inStock = (p: CatalogProduct, stock: Stock) => p.variants.some((v) => availableOf(stock, v.id) > 0)

export function productCard(p: CatalogProduct, stock: Stock): ProductCardData {
  const category = CATEGORIES.find((c) => c.id === p.categoryId)
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    categoryName: category?.name,
    categorySlug: category?.slug,
    price: p.salePrice,
    mrp: p.mrp,
    discountPct: discountPct(p.mrp, p.salePrice),
    imageUrl: p.images[0]?.url,
    hoverImageUrl: p.images[1]?.url,
    colors: p.colorIds.map((id) => COLORS.find((c) => c.id === id)!).map((c) => ({ id: c.id, name: c.name, hexCode: c.hexCode })),
    inStock: inStock(p, stock),
    featured: p.featured,
    newArrival: p.newArrival,
    festive: p.festive,
    ...ratingOf(p.id),
  }
}

export function productDetail(p: CatalogProduct, stock: Stock): ProductDetail {
  const category = CATEGORIES.find((c) => c.id === p.categoryId)
  const sizeOrder = (id: number) => SIZES.find((s) => s.id === id)?.sortOrder ?? 0
  const variants: ProductVariant[] = [...p.variants]
    .sort((a, b) => sizeOrder(a.sizeId) - sizeOrder(b.sizeId) || a.colorName.localeCompare(b.colorName))
    .map((v) => {
      const available = availableOf(stock, v.id)
      const price = priceOf(p, v)
      return {
        id: v.id,
        sku: v.sku,
        sizeId: v.sizeId,
        sizeLabel: v.sizeLabel,
        colorId: v.colorId,
        colorName: v.colorName,
        colorHex: v.colorHex,
        price,
        mrp: p.mrp,
        discountPct: discountPct(p.mrp, price),
        inStock: available > 0,
        availableQty: Math.min(available, BUSINESS.maxQtyPerItem),
        lowStock: available > 0 && available <= BUSINESS.lowStockThreshold,
      }
    })
  const sizeIds = [...new Set(p.variants.map((v) => v.sizeId))].sort((a, b) => sizeOrder(a) - sizeOrder(b))
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    sku: p.skuBase,
    description: p.description,
    fabric: p.fabric,
    careInstructions: p.careInstructions,
    category: category ? { id: category.id, name: category.name, slug: category.slug } : undefined,
    price: p.salePrice,
    mrp: p.mrp,
    discountPct: discountPct(p.mrp, p.salePrice),
    inStock: inStock(p, stock),
    featured: p.featured,
    newArrival: p.newArrival,
    festive: p.festive,
    ...ratingOf(p.id),
    images: p.images.map((i) => ({ id: i.id, url: i.url, altText: i.altText, primary: i.primary, sortOrder: i.sortOrder })),
    sizes: sizeIds.map((id) => ({
      id,
      label: SIZES.find((s) => s.id === id)!.label,
      inStock: p.variants.some((v) => v.sizeId === id && availableOf(stock, v.id) > 0),
    })),
    colors: p.colorIds.map((id) => {
      const c = COLORS.find((x) => x.id === id)!
      return { id: c.id, name: c.name, hexCode: c.hexCode, inStock: p.variants.some((v) => v.colorId === id && availableOf(stock, v.id) > 0) }
    }),
    variants,
  }
}

export function categoryNodes(): CategoryNode[] {
  return CATEGORIES.map((c, i) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageUrl: `/placeholders/category-${c.slug}.svg`,
    description: c.description,
    sortOrder: (i + 1) * 10,
    active: true,
    showOnHome: true,
    productCount: PRODUCTS.filter((p) => p.categoryId === c.id).length,
    children: [],
  }))
}

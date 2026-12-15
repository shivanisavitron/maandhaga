/**
 * Static catalogue of the demo shop: 8 categories, 24 products with sizes, colours and stock, banners, collections,
 * testimonials and seeded reviews. It is generated deterministically from the tables below (nothing random), so product
 * and variant ids are stable across reloads. Only the stock levels are mutable (they live in the mock database).
 * Images are the SVG placeholders the backend serves at /placeholders/** (product-1..12, hero-*, collection-*, ...).
 */
import type { Banner, ColorOption, ProductFilterOptions, SizeOption, Testimonial } from '../types/catalog'

export interface SeedCategory {
  id: number
  name: string
  slug: string
  code: string
  description: string
}

export const CATEGORIES: SeedCategory[] = [
  { id: 1, name: 'Kurtis', slug: 'kurtis', code: 'KUR', description: 'Everyday and occasion kurtis in cotton, linen and silk blends.' },
  { id: 2, name: 'Ethnic Suits', slug: 'ethnic-suits', code: 'SUI', description: 'Salwar, palazzo and straight suit sets with dupattas.' },
  { id: 3, name: 'Dresses', slug: 'dresses', code: 'DRE', description: 'Easy ethnic-print dresses from A-line to maxi.' },
  { id: 4, name: 'Co-ord Sets', slug: 'co-ord-sets', code: 'COR', description: 'Matching sets that go from desk to dinner.' },
  { id: 5, name: 'Sarees', slug: 'sarees', code: 'SAR', description: 'Handloom, silk and cotton sarees with blouse pieces.' },
  { id: 6, name: 'Festive Collection', slug: 'festive-collection', code: 'FES', description: 'Zari, velvet and sequin pieces for celebrations.' },
  { id: 7, name: 'Everyday Ethnic Wear', slug: 'everyday-ethnic-wear', code: 'EVD', description: 'Soft, easy-care ethnic wear for every day.' },
]

export const SIZES: SizeOption[] = [
  { id: 1, label: 'XS', sortOrder: 10 },
  { id: 2, label: 'S', sortOrder: 20 },
  { id: 3, label: 'M', sortOrder: 30 },
  { id: 4, label: 'L', sortOrder: 40 },
  { id: 5, label: 'XL', sortOrder: 50 },
  { id: 6, label: 'XXL', sortOrder: 60 },
  { id: 7, label: '3XL', sortOrder: 70 },
  { id: 8, label: 'FREE', sortOrder: 80 },
]

export const COLORS: ColorOption[] = [
  { id: 1, name: 'Maroon', hexCode: '#6D1F2B' },
  { id: 2, name: 'Navy', hexCode: '#1F2A44' },
  { id: 3, name: 'Emerald', hexCode: '#1E7B5A' },
  { id: 4, name: 'Rose', hexCode: '#E8A0B4' },
  { id: 5, name: 'Ivory', hexCode: '#F3EBDD' },
  { id: 6, name: 'Black', hexCode: '#1C1C1C' },
  { id: 7, name: 'Red', hexCode: '#C0392B' },
  { id: 8, name: 'Peach', hexCode: '#F2B8A0' },
  { id: 9, name: 'Indigo', hexCode: '#3F4C8C' },
  { id: 10, name: 'Mustard', hexCode: '#D4A017' },
  { id: 11, name: 'Olive', hexCode: '#6B7A3A' },
  { id: 12, name: 'Mauve', hexCode: '#9B6B8E' },
  { id: 13, name: 'Gold', hexCode: '#C9A24A' },
  { id: 14, name: 'Sky Blue', hexCode: '#7FB2D6' },
  { id: 15, name: 'Teal', hexCode: '#2A7F80' },
]

type SizeSet = 'S-XL' | 'XS-XXL' | 'S-XXL' | 'FREE'
const SIZE_SETS: Record<SizeSet, number[]> = {
  'S-XL': [2, 3, 4, 5],
  'XS-XXL': [1, 2, 3, 4, 5, 6],
  'S-XXL': [2, 3, 4, 5, 6],
  FREE: [8],
}

interface SeedProduct {
  name: string
  cat: number
  mrp: number
  sale: number
  colors: number[]
  sizes: SizeSet
  /** product-N.svg numbers (1..12), or 101..110 for the real photos look-1..10.jpg; first is primary, second is the hover image */
  img: number[]
  fabric: string
  care: string
  desc: string
  sold: number
  featured?: boolean
  isNew?: boolean
  festive?: boolean
}

const MACHINE = 'Machine wash cold with similar colours. Do not bleach. Dry in shade. Iron on low heat.'
const HAND = 'Dry clean or gentle hand wash in cold water. Do not wring. Dry in shade. Steam iron on low heat.'

// Order = id (1..24). Three per category, six sarees.
const SEEDS: SeedProduct[] = [
  { name: 'Jaipur Block Print Cotton Kurti', cat: 1, mrp: 1499, sale: 999, colors: [10, 15, 7], sizes: 'XS-XXL', img: [102, 109], fabric: 'Pure cotton', care: MACHINE, sold: 142, featured: true, desc: 'A breezy straight kurti hand block printed by artisans in Jaipur, with a relaxed fit and side slits for easy movement.' },
  { name: 'Chikankari Straight Kurti', cat: 1, mrp: 2199, sale: 1699, colors: [5, 8, 14], sizes: 'S-XXL', img: [103, 108], fabric: 'Cotton mulmul', care: HAND, sold: 98, isNew: true, desc: 'Delicate Lucknowi chikankari embroidery on soft mulmul. Light enough for summer afternoons, polished enough for lunch dates.' },
  { name: 'Anarkali Flared Kurti with Embroidery', cat: 1, mrp: 2999, sale: 2299, colors: [1, 2], sizes: 'S-XXL', img: [110, 109], fabric: 'Rayon blend', care: HAND, sold: 76, featured: true, desc: 'A flowing anarkali silhouette with tonal thread embroidery at the yoke and a graceful flare from the waist.' },
  { name: 'Banarasi Silk Salwar Suit Set', cat: 2, mrp: 5499, sale: 4299, colors: [3, 1], sizes: 'S-XL', img: [107, 101], fabric: 'Banarasi silk blend', care: HAND, sold: 54, festive: true, desc: 'A three-piece suit in woven Banarasi silk blend with a contrast dupatta, made for weddings and family functions.' },
  { name: 'Cotton Palazzo Suit Set', cat: 2, mrp: 2799, sale: 1999, colors: [4, 11, 9], sizes: 'XS-XXL', img: [108, 103], fabric: 'Cotton', care: MACHINE, sold: 88, isNew: true, desc: 'Printed kurta, wide-leg palazzo and a soft cotton dupatta. An easy set you can wear all day.' },
  { name: 'Georgette Straight Suit with Dupatta', cat: 2, mrp: 3999, sale: 2999, colors: [2, 12], sizes: 'S-XL', img: [109, 102], fabric: 'Georgette', care: HAND, sold: 41, desc: 'A fluid georgette straight suit with delicate neckline work and a matching printed dupatta.' },
  { name: 'Floral Cotton A-Line Dress', cat: 3, mrp: 2299, sale: 1599, colors: [8, 14, 4], sizes: 'XS-XXL', img: [109, 110], fabric: 'Cotton', care: MACHINE, sold: 63, isNew: true, desc: 'An A-line dress in a soft floral print with a smocked back and pockets. Wears well with juttis or sneakers.' },
  { name: 'Ethnic Print Maxi Dress', cat: 3, mrp: 2999, sale: 2199, colors: [15, 9], sizes: 'S-XXL', img: [110, 109], fabric: 'Viscose crepe', care: HAND, sold: 71, featured: true, desc: 'A full-length maxi in a traditional paisley print with a tie waist and flutter sleeves.' },
  { name: 'Tiered Cotton Midi Dress', cat: 3, mrp: 2499, sale: 1799, colors: [10, 11], sizes: 'S-XL', img: [101, 109], fabric: 'Cotton voile', care: MACHINE, sold: 35, desc: 'A tiered midi dress in airy cotton voile with a gentle gather and three-quarter sleeves.' },
  { name: 'Linen Co-ord Set', cat: 4, mrp: 3299, sale: 2499, colors: [5, 11, 6], sizes: 'XS-XXL', img: [108, 103], fabric: 'Linen blend', care: MACHINE, sold: 57, isNew: true, desc: 'A relaxed linen blend top and trouser set in earthy shades. Mix and match the pieces or wear them together.' },
  { name: 'Printed Kurta and Pants Co-ord', cat: 4, mrp: 2799, sale: 2099, colors: [7, 2], sizes: 'S-XXL', img: [102, 107], fabric: 'Cotton', care: MACHINE, sold: 66, featured: true, desc: 'A straight kurta with matching cigarette pants in a small geometric print. Office friendly, festival ready.' },
  { name: 'Block Print Shirt and Palazzo Set', cat: 4, mrp: 3499, sale: 2599, colors: [10, 15], sizes: 'S-XL', img: [101, 108], fabric: 'Cotton linen', care: MACHINE, sold: 29, desc: 'A collared block print shirt with wide palazzos. Breathable and made for long summer days.' },
  { name: 'Kanjivaram Silk Saree', cat: 5, mrp: 12999, sale: 9499, colors: [1, 3, 13], sizes: 'FREE', img: [115, 113], fabric: 'Pure silk', care: 'Dry clean only. Store folded in a muslin cloth and refold every few months.', sold: 38, featured: true, festive: true, desc: 'A traditional Kanjivaram weave with a rich zari border and a contrast pallu. Comes with an unstitched blouse piece.' },
  { name: 'Chanderi Cotton Silk Saree', cat: 5, mrp: 4999, sale: 3699, colors: [4, 14, 10], sizes: 'FREE', img: [111, 112], fabric: 'Chanderi cotton silk', care: 'Dry clean recommended. Dry in shade.', sold: 52, isNew: true, desc: 'Lightweight Chanderi with a subtle sheen and a woven buti body. Drapes beautifully and weighs almost nothing.' },
  { name: 'Linen Handloom Saree', cat: 5, mrp: 3999, sale: 2999, colors: [5, 15], sizes: 'FREE', img: [116, 111], fabric: 'Handloom linen', care: 'Gentle hand wash in cold water. Dry in shade. Iron while slightly damp.', sold: 44, desc: 'A handloom linen saree with a temple-border pallu. Crisp, cool and easy to carry in warm weather.' },
  { name: 'Zari Work Festive Kurta Set', cat: 6, mrp: 6999, sale: 5299, colors: [1, 13], sizes: 'S-XXL', img: [104, 107], fabric: 'Silk blend', care: HAND, sold: 59, festive: true, featured: true, desc: 'A festive kurta, churidar and dupatta set with zari work on the yoke and borders. Lined for comfort.' },
  { name: 'Velvet Anarkali Gown', cat: 6, mrp: 8499, sale: 6499, colors: [2, 3], sizes: 'S-XL', img: [110, 105], fabric: 'Velvet', care: 'Dry clean only. Store hanging.', sold: 33, festive: true, desc: 'A floor-length velvet anarkali with antique gold embroidery. Statement winter wear for receptions and weddings.' },
  { name: 'Sequin Palazzo Festive Set', cat: 6, mrp: 5999, sale: 4499, colors: [4, 6], sizes: 'XS-XXL', img: [106, 110], fabric: 'Georgette with sequins', care: 'Dry clean only. Do not iron on the sequins.', sold: 47, festive: true, isNew: true, desc: 'A sequinned short kurta with flared palazzos and a sheer dupatta. Made to catch the light at evening events.' },
  { name: 'Daily Wear Cotton Kurti', cat: 7, mrp: 999, sale: 699, colors: [7, 15, 10], sizes: 'XS-XXL', img: [103, 109], fabric: 'Cotton', care: MACHINE, sold: 210, desc: 'Our everyday kurti. Soft cotton, a simple cut and a print that hides the day. Stocked in every size.' },
  { name: 'Printed Rayon Kurti with Pants', cat: 7, mrp: 1799, sale: 1299, colors: [9, 8], sizes: 'S-XXL', img: [102, 108], fabric: 'Rayon', care: MACHINE, sold: 120, desc: 'A rayon kurti and matching pants in a small floral print. Light, wrinkle resistant and easy to wash.' },
  { name: 'Soft Cotton Straight Kurti', cat: 7, mrp: 1299, sale: 899, colors: [5, 14], sizes: 'XS-XXL', img: [101, 107], fabric: 'Cotton', care: MACHINE, sold: 150, isNew: true, desc: 'A straight kurti in washed cotton with a mandarin collar and a pocket. Gets softer with every wash.' },
  { name: 'Banarasi Silk Royal Blue Saree', cat: 5, mrp: 7999, sale: 5999, colors: [2, 13], sizes: 'FREE', img: [113, 115], fabric: 'Banarasi silk', care: 'Dry clean only. Store folded in a muslin cloth.', sold: 58, featured: true, festive: true, desc: 'A royal blue Banarasi silk saree with a wide silver zari border and pallu. Comes with an unstitched blouse piece.' },
  { name: 'Organza Embroidered Party Saree', cat: 5, mrp: 6499, sale: 4799, colors: [12, 1], sizes: 'FREE', img: [114, 112], fabric: 'Organza', care: 'Dry clean only. Do not wring.', sold: 44, isNew: true, desc: 'A sheer organza saree with scattered embroidery and a scalloped border. Light, graceful and made for evenings.' },
  { name: 'Black Sequin Stripe Saree', cat: 5, mrp: 4999, sale: 3499, colors: [6, 13], sizes: 'FREE', img: [116, 114], fabric: 'Georgette with sequins', care: 'Dry clean only. Do not iron on the sequins.', sold: 37, isNew: true, desc: 'A black georgette saree with a sequin stripe pallu and a contrast border. Easy to drape, striking to wear.' },
]

export interface CatalogVariant {
  id: number
  productId: number
  sku: string
  sizeId: number
  sizeLabel: string
  colorId: number
  colorName: string
  colorHex: string
  priceOverride?: number
  /** Stock the shop starts with; the live level is `db.stock[variantId]`. */
  initialStock: number
}

export interface CatalogProduct {
  id: number
  slug: string
  name: string
  skuBase: string
  description: string
  fabric: string
  careInstructions: string
  categoryId: number
  mrp: number
  salePrice: number
  featured: boolean
  festive: boolean
  newArrival: boolean
  soldCount: number
  createdAt: string
  images: { id: number; url: string; altText: string; primary: boolean; sortOrder: number }[]
  colorIds: number[]
  variants: CatalogVariant[]
}

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const DAY = 86_400_000

/** Fixed reference "now" for catalogue timestamps (so ids and ordering never depend on when the page loads). */
const CATALOG_EPOCH = Date.UTC(2026, 10, 1)

function buildProducts(): CatalogProduct[] {
  let variantId = 100
  return SEEDS.map((s, i) => {
    const id = i + 1
    const category = CATEGORIES.find((c) => c.id === s.cat)!
    const skuBase = `MD-${category.code}-${(100000 + id * 7919).toString(36).toUpperCase().slice(-6)}`
    const colors = s.colors.map((cid) => COLORS.find((c) => c.id === cid)!)
    const sizes = SIZE_SETS[s.sizes].map((sid) => SIZES.find((z) => z.id === sid)!)
    const variants: CatalogVariant[] = []
    for (const [ci, color] of colors.entries()) {
      for (const [si, size] of sizes.entries()) {
        let stock = ((id * 7 + si * 3 + ci * 5) % 13) + 4
        // A few low-stock lines (<= 5 left) and sold-out variants so every stock state is visible in the UI.
        if ((id + si + ci) % 9 === 0) stock = 2 + ((id + si) % 3)
        if (id === 2 && color.name === 'Peach' && size.label === 'L') stock = 0
        if (id === 17 && size.label === 'XL') stock = 0
        if (id === 12) stock = 0 // a whole product that is sold out
        const priceOverride = (id === 3 || id === 4) && size.label === 'XXL' ? s.sale + 100 : undefined
        variants.push({
          id: variantId++,
          productId: id,
          sku: `${skuBase}-${size.label}-${color.name.toUpperCase().replace(/\s+/g, '-')}`,
          sizeId: size.id,
          sizeLabel: size.label,
          colorId: color.id,
          colorName: color.name,
          colorHex: color.hexCode,
          priceOverride,
          initialStock: stock,
        })
      }
    }
    return {
      id,
      slug: slugify(s.name),
      name: s.name,
      skuBase,
      description: s.desc,
      fabric: s.fabric,
      careInstructions: s.care,
      categoryId: s.cat,
      mrp: s.mrp,
      salePrice: s.sale,
      featured: !!s.featured,
      festive: !!s.festive,
      newArrival: !!s.isNew,
      soldCount: s.sold,
      createdAt: new Date(CATALOG_EPOCH - (SEEDS.length - id) * 3 * DAY).toISOString(),
      images: s.img.map((n, k) => ({ id: id * 10 + k, url: n >= 101 ? `/placeholders/look-${n - 100}.jpg` : `/placeholders/product-${n}.svg`, altText: `${s.name} - view ${k + 1}`, primary: k === 0, sortOrder: k })),
      colorIds: s.colors,
      variants,
    }
  })
}

export const PRODUCTS: CatalogProduct[] = buildProducts()

export const PRODUCT_BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]))
export const PRODUCT_BY_SLUG = new Map(PRODUCTS.map((p) => [p.slug, p]))
export const VARIANT_BY_ID = new Map(PRODUCTS.flatMap((p) => p.variants.map((v) => [v.id, { product: p, variant: v }] as const)))

export function variantsInitialStock(): Record<number, number> {
  const out: Record<number, number> = {}
  for (const p of PRODUCTS) for (const v of p.variants) out[v.id] = v.initialStock
  return out
}

export function discountPct(mrp: number, price: number): number {
  return mrp > 0 ? Math.round(((mrp - price) / mrp) * 10000) / 100 : 0
}

// ---- reviews ---------------------------------------------------------------------------------------------------------

export interface SeedReview {
  id: number
  productId: number
  rating: number
  title: string
  body: string
  reviewerName: string
  verifiedPurchase: boolean
  createdAt: string
}

const REVIEW_TEMPLATES: { rating: number; title: string; body: string }[] = [
  { rating: 5, title: 'Lovely', body: 'Great fabric and fit. Exactly like the pictures and the stitching is neat.' },
  { rating: 5, title: 'Worth every rupee', body: 'The quality is far better than I expected at this price. Got many compliments.' },
  { rating: 4, title: 'Very comfortable', body: 'Soft and light. I would order one size up if you like a relaxed fit.' },
  { rating: 5, title: 'Perfect for the festive season', body: 'Wore it to a family function and it looked premium. Packaging was lovely too.' },
  { rating: 4, title: 'Nice colour', body: 'The colour is slightly deeper than on the screen but just as beautiful in person.' },
  { rating: 3, title: 'Good, not great', body: 'Fabric is nice but the length was a little short for me. Delivery was quick.' },
  { rating: 5, title: 'My new favourite', body: 'Washed it twice already and it still looks new. Will buy more colours.' },
  { rating: 4, title: 'Pretty and easy to style', body: 'Pairs well with my silver jewellery. The fit is true to size.' },
]
const REVIEWERS = ['Priya S.', 'Meera K.', 'Ananya R.', 'Kavya N.', 'Ishita M.', 'Sneha P.', 'Divya T.', 'Pooja V.', 'Rhea D.', 'Aarti L.']

export const SEED_REVIEWS: SeedReview[] = PRODUCTS.flatMap((p) => {
  const count = p.id === 12 ? 1 : 1 + ((p.id * 3 + Math.floor(p.soldCount / 40)) % 5)
  return Array.from({ length: count }, (_, k) => {
    const t = REVIEW_TEMPLATES[(p.id + k * 3) % REVIEW_TEMPLATES.length]
    return {
      id: p.id * 100 + k,
      productId: p.id,
      rating: t.rating,
      title: t.title,
      body: t.body,
      reviewerName: REVIEWERS[(p.id + k * 2) % REVIEWERS.length],
      verifiedPurchase: (p.id + k) % 4 !== 3,
      createdAt: new Date(CATALOG_EPOCH + (k * 4 + (p.id % 5)) * DAY).toISOString(),
    }
  })
})

export function ratingOf(productId: number): { avgRating: number; reviewCount: number } {
  const own = SEED_REVIEWS.filter((r) => r.productId === productId)
  if (own.length === 0) return { avgRating: 0, reviewCount: 0 }
  const avg = own.reduce((sum, r) => sum + r.rating, 0) / own.length
  return { avgRating: Math.round(avg * 100) / 100, reviewCount: own.length }
}

// ---- content ---------------------------------------------------------------------------------------------------------

// Hero slides: offer copy on the left over a colour gradient, photos on the right.
export const HERO_BANNERS: Banner[] = [
  { placement: 'HERO', id: 1, title: 'The Festive Edit', subtitle: 'Zari, silk and sequins for the season. Up to 30% off, free shipping above ₹1,999.', cta1Label: 'Shop Now', cta1Url: '/shop?sort=newest', cta2Label: 'Explore Collection', cta2Url: '/shop?category=festive-collection', imageUrl: '/placeholders/hero-1.jpg', mobileImageUrl: '/placeholders/hero-mobile.jpg', textPosition: 'LEFT' },
  { placement: 'HERO', id: 2, title: 'Sarees, Freshly Draped', subtitle: 'Banarasi, organza and handloom sarees. Up to 35% off.', cta1Label: 'Shop Sarees', cta1Url: '/shop?category=sarees', imageUrl: '/placeholders/hero-2.jpg', mobileImageUrl: '/placeholders/hero-mobile.jpg', textPosition: 'LEFT' },
  { placement: 'HERO', id: 6, title: 'Kurtis & Suits', subtitle: 'Everyday ethnic wear from ₹699. Easy returns, cash on delivery.', cta1Label: 'Shop Kurtis', cta1Url: '/shop?category=kurtis', cta2Label: 'Shop Suits', cta2Url: '/shop?category=ethnic-suits', imageUrl: '/placeholders/hero-3.jpg', mobileImageUrl: '/placeholders/hero-mobile.jpg', textPosition: 'LEFT' },
  { placement: 'HERO', id: 7, title: 'Lehengas & Wedding Wear', subtitle: 'Brocade, net and zari for the wedding season.', cta1Label: 'Shop Festive', cta1Url: '/shop?category=festive-collection', imageUrl: '/placeholders/hero-4.jpg', mobileImageUrl: '/placeholders/hero-mobile.jpg', textPosition: 'LEFT' },
]

export const FESTIVE_BANNERS: Banner[] = [
  {
    id: 3,
    placement: 'FESTIVE',
    title: 'The Festive Edit',
    subtitle: 'Zari, velvet and sequins for the season of celebrations.',
    cta1Label: 'Shop Now',
    cta1Url: '/shop?category=festive-collection',
    cta2Label: 'Explore Collection',
    cta2Url: '/shop?sort=popular',
    imageUrl: '/placeholders/festive.jpg',
    textPosition: 'LEFT',
  },
]

export const PROMO_BANNERS: Banner[] = [
  {
    id: 4,
    placement: 'PROMO',
    title: 'Free shipping above ₹1,999',
    subtitle: 'Use code SAVE10 for 10% off your first order.',
    cta1Label: 'Shop Now',
    cta1Url: '/shop',
    imageUrl: '/placeholders/promo.jpg',
    textPosition: 'LEFT',
  },
]

export interface SeedCollection {
  id: number
  name: string
  slug: string
  description: string
  imageUrl: string
  productIds: number[]
}

export const COLLECTIONS: SeedCollection[] = [
  { id: 1, name: 'Wedding Edit', slug: 'wedding-edit', description: 'Silks, zari and statement sets for the wedding season.', imageUrl: '/placeholders/collection-1.jpg', productIds: [13, 4, 16, 17, 14, 22] },
  { id: 2, name: 'Everyday Essentials', slug: 'everyday-essentials', description: 'Soft, easy pieces you will reach for every morning.', imageUrl: '/placeholders/collection-2.jpg', productIds: [19, 20, 21, 5, 10, 11] },
  { id: 3, name: 'Summer Cottons', slug: 'summer-cottons', description: 'Light cottons and linens that stay cool in the heat.', imageUrl: '/placeholders/collection-3.jpg', productIds: [1, 7, 8, 9, 15, 2] },
]

export const TESTIMONIALS: Testimonial[] = [
  { id: 1, customerName: 'Priya', location: 'Chennai', quote: 'The Kanjivaram I ordered looked even better in person. The packaging was beautiful and delivery was on time.', rating: 5, avatarUrl: '/placeholders/avatar-1.svg' },
  { id: 2, customerName: 'Meera K.', location: 'Pune', quote: 'Finally a brand where the sizes are true and the fabric feels premium. My go-to for festive shopping.', rating: 5, avatarUrl: '/placeholders/avatar-2.svg' },
  { id: 3, customerName: 'Ananya R.', location: 'Bengaluru', quote: 'Easy returns and a very helpful team. The cotton kurtis wash really well.', rating: 4, avatarUrl: '/placeholders/avatar-3.svg' },
  { id: 4, customerName: 'Kavya N.', location: 'Hyderabad', quote: 'I wore the velvet anarkali to a wedding and got compliments all night.', rating: 5, avatarUrl: '/placeholders/avatar-4.svg' },
  { id: 5, customerName: 'Ishita M.', location: 'Kolkata', quote: 'Lovely handloom sarees at honest prices. Cash on delivery made it easy to try the brand.', rating: 4, avatarUrl: '/placeholders/avatar-5.svg' },
  { id: 6, customerName: 'Sneha P.', location: 'Jaipur', quote: 'The block print kurti is my favourite summer outfit. I ordered two more colours.', rating: 5, avatarUrl: '/placeholders/avatar-6.svg' },
]

export const CMS_PAGES: Record<string, { title: string; bodyHtml: string; seoDescription: string }> = {
  'shipping-policy': {
    title: 'Shipping Policy',
    seoDescription: 'Delivery times, shipping charges and tracking for MAANDHAGA orders.',
    bodyHtml: `<p><em>Demo content: this is placeholder policy text served by the mock API, not legal advice.</em></p>
<h2>Delivery times</h2>
<p>Orders are processed within 1 to 2 business days. Metro cities usually receive their parcel in 3 to 5 days, the rest of India in 5 to 8 days.</p>
<h2>Shipping charges</h2>
<p>Shipping is free on orders of ₹1,999 and above. Below that a flat fee of ₹99 applies. Cash on delivery orders carry an additional ₹49 handling fee.</p>
<h2>Tracking</h2>
<p>Once your parcel ships you will see the courier and tracking number under <strong>My Orders</strong>.</p>`,
  },
  'return-policy': {
    title: 'Return Policy',
    seoDescription: 'Returns and exchanges within 7 days of delivery.',
    bodyHtml: `<p><em>Demo content: placeholder policy text, not legal advice.</em></p>
<h2>7-day returns</h2>
<p>You can request a return or exchange within 7 days of delivery from <strong>My Orders</strong>. Items must be unused, unwashed and have their tags attached.</p>
<h2>Refunds</h2>
<p>Once we receive and inspect the item, your refund is processed. Cash on delivery refunds are paid out to the bank account you share with our team.</p>
<h2>Non-returnable items</h2>
<ul><li>Jewellery that has been worn</li><li>Customised or altered pieces</li></ul>`,
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    seoDescription: 'How MAANDHAGA collects and protects your personal data.',
    bodyHtml: `<p><em>Demo content: placeholder policy text, not legal advice.</em></p>
<h2>What we collect</h2>
<p>Your name, contact details, delivery addresses and order history, so we can deliver your orders and support you.</p>
<h2>How we use it</h2>
<p>We use your data only to fulfil orders, provide support and, if you opt in, send you news about new arrivals. We never sell your data.</p>
<h2>Your choices</h2>
<p>You can update your details from <strong>My Account</strong> or write to us to delete your account.</p>`,
  },
  terms: {
    title: 'Terms and Conditions',
    seoDescription: 'The terms that apply when you shop at MAANDHAGA.',
    bodyHtml: `<p><em>Demo content: placeholder terms, not legal advice.</em></p>
<h2>Orders and pricing</h2>
<p>All prices are in Indian Rupees and include GST. We may cancel an order if an item is out of stock or mispriced; you will be notified and refunded in full.</p>
<h2>Colours</h2>
<p>Product colours may differ slightly from the photos because of screen settings and the natural variation of handloom fabric.</p>`,
  },
  about: {
    title: 'About MAANDHAGA',
    seoDescription: 'Premium Indian ethnic wear, thoughtfully curated for every occasion.',
    bodyHtml: `<h2>Elegance Woven in Tradition.</h2>
<p>MAANDHAGA brings together kurtis, suits, dresses, co-ord sets and sarees from weavers and workshops across India. Each piece is chosen for its fabric, finish and the way it wears.</p>
<p><em>Demo content served by the mock API.</em></p>
<h2>What we care about</h2>
<ul><li>Honest fabrics and clear care instructions</li><li>True-to-size fits</li><li>Fair prices and easy returns</li></ul>`,
  },
  contact: {
    title: 'Contact Us',
    seoDescription: 'Reach the MAANDHAGA customer care team.',
    bodyHtml: `<p>We are happy to help with orders, sizing and returns.</p>
<p><strong>Email:</strong> hello@maandhaga.example<br /><strong>Phone:</strong> +91 98765 43210 (Mon to Sat, 10am to 6pm)</p>
<p><strong>Address:</strong> 12 Weavers Lane, Jaipur, Rajasthan 302001</p>
<p><em>Demo content served by the mock API.</em></p>`,
  },
}

export function filterOptions(): ProductFilterOptions {
  const sizeIds = new Set<number>()
  const colorIds = new Set<number>()
  for (const p of PRODUCTS) for (const v of p.variants) {
    sizeIds.add(v.sizeId)
    colorIds.add(v.colorId)
  }
  const prices = PRODUCTS.flatMap((p) => [p.salePrice, ...p.variants.flatMap((v) => (v.priceOverride ? [v.priceOverride] : []))])
  return {
    sizes: SIZES.filter((s) => sizeIds.has(s.id)),
    colors: COLORS.filter((c) => colorIds.has(c.id)),
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
  }
}

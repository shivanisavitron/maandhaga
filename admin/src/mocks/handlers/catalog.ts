/** Admin catalogue: categories, sizes, colours, products (+variants, images), inventory (docs/api/catalog.md). */
import type { AdminProduct, ProductImage, ProductVariant } from '../../types/catalog'
import { mediaUrlError } from '../../features/settings/shared/validators'
import type { Db } from '../db'
import { changeStock, iso } from '../domain'
import { badRequest, business, conflict, invalid, notFound } from '../errors'
import { nextId } from '../ids'
import { created, pageOf, route, type Ctx } from '../mockHttp'
import { storeUpload } from '../mediaStore'
import { Checks, blankToUndefined, by, isNum, slugify, uniqueSlug } from '../util'
import { categoryView, findVariant, inventoryRow, productListItem, productView } from '../views'

const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED']

// ---- categories ------------------------------------------------------------------------------------------------------

type CategoryBody = { name?: string; slug?: string | null; parentId?: number | null; imageUrl?: string | null; description?: string | null; sortOrder?: number | null; active?: boolean; showOnHome?: boolean }

function categoryFields(db: Db, body: CategoryBody, selfId?: number) {
  const c = new Checks()
  const name = c.text(body, 'name', { required: true, max: 120 })
  const image = blankToUndefined(body.imageUrl)
  if (image) {
    const msg = mediaUrlError(image)
    if (msg) c.add('imageUrl', msg)
  }
  const description = blankToUndefined(body.description)
  if (description && description.length > 2000) c.add('description', 'size must be at most 2000')
  c.throwIfAny()
  if (body.parentId !== undefined && body.parentId !== null) {
    const parent = db.categories.find((x) => x.id === body.parentId)
    if (!parent) throw notFound('CATEGORY_NOT_FOUND', 'Parent category not found.')
    // No cycles: walk up from the chosen parent.
    for (let cur: typeof parent | undefined = parent; cur; cur = db.categories.find((x) => x.id === cur?.parentId)) {
      if (selfId !== undefined && cur.id === selfId) throw badRequest('INVALID_PARENT', 'A category cannot be placed under itself or one of its own sub-categories.')
    }
  }
  return { name, image, description }
}

export const categoryHandlers = [
  route('get', '/admin/categories', 'admin', (ctx) => [...ctx.db.categories].sort(by((c) => c.sortOrder, (c) => c.name)).map((c) => categoryView(ctx.db, c))),

  route('get', '/admin/categories/:id', 'admin', (ctx) => {
    const c = ctx.db.categories.find((x) => x.id === ctx.id())
    if (!c) throw notFound('CATEGORY_NOT_FOUND', 'Category not found.')
    return categoryView(ctx.db, c)
  }),

  route('post', '/admin/categories', 'admin', async (ctx) => {
    const body = await ctx.body<CategoryBody>()
    const { name, image, description } = categoryFields(ctx.db, body)
    const requested = blankToUndefined(body.slug)
    const slug = requested ? slugify(requested) : uniqueSlug(slugify(name), (s) => ctx.db.categories.some((x) => x.slug === s))
    if (requested && ctx.db.categories.some((x) => x.slug === slug)) throw conflict('SLUG_TAKEN', 'That slug is already used by another category.')
    const category = {
      id: nextId(ctx.db, 'category'),
      name,
      slug,
      parentId: body.parentId ?? undefined,
      imageUrl: image,
      description,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : Math.max(0, ...ctx.db.categories.map((x) => x.sortOrder)) + 10,
      active: body.active !== false,
      showOnHome: body.showOnHome === true,
    }
    ctx.db.categories.push(category)
    return created(categoryView(ctx.db, category))
  }),

  route('put', '/admin/categories/:id', 'admin', async (ctx) => {
    const category = ctx.db.categories.find((x) => x.id === ctx.id())
    if (!category) throw notFound('CATEGORY_NOT_FOUND', 'Category not found.')
    const body = await ctx.body<CategoryBody>()
    const { name, image, description } = categoryFields(ctx.db, body, category.id)
    const requested = blankToUndefined(body.slug)
    if (requested && slugify(requested) !== category.slug) {
      const slug = slugify(requested)
      if (ctx.db.categories.some((x) => x.slug === slug && x.id !== category.id)) throw conflict('SLUG_TAKEN', 'That slug is already used by another category.')
      category.slug = slug
    }
    Object.assign(category, {
      name,
      parentId: body.parentId ?? undefined,
      imageUrl: image,
      description,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : category.sortOrder,
      active: body.active !== false,
      showOnHome: body.showOnHome === true,
    })
    return categoryView(ctx.db, category)
  }),

  route('delete', '/admin/categories/:id', 'admin', (ctx) => {
    const category = ctx.db.categories.find((x) => x.id === ctx.id())
    if (!category) throw notFound('CATEGORY_NOT_FOUND', 'Category not found.')
    if (ctx.db.products.some((p) => p.categoryId === category.id) || ctx.db.categories.some((x) => x.parentId === category.id)) {
      throw conflict('CATEGORY_IN_USE', 'This category still has products or sub-categories.')
    }
    ctx.db.categories = ctx.db.categories.filter((x) => x.id !== category.id)
    return null
  }),
]

// ---- sizes and colours -----------------------------------------------------------------------------------------------

export const sizeColorHandlers = [
  route('get', '/admin/sizes', 'admin', (ctx) => [...ctx.db.sizes].sort(by((s) => s.sortOrder, (s) => s.label))),

  route('post', '/admin/sizes', 'admin', async (ctx) => {
    const body = await ctx.body<{ label?: string; sortOrder?: number | null }>()
    const c = new Checks()
    const label = c.text(body, 'label', { required: true, max: 20 }).toUpperCase()
    c.throwIfAny()
    if (ctx.db.sizes.some((s) => s.label.toUpperCase() === label)) throw conflict('SIZE_EXISTS', `The size ${label} already exists.`)
    const size = { id: nextId(ctx.db, 'size'), label, sortOrder: isNum(body.sortOrder) ? body.sortOrder : Math.max(0, ...ctx.db.sizes.map((s) => s.sortOrder)) + 10 }
    ctx.db.sizes.push(size)
    return created(size)
  }),

  route('put', '/admin/sizes/:id', 'admin', async (ctx) => {
    const size = ctx.db.sizes.find((s) => s.id === ctx.id())
    if (!size) throw notFound('SIZE_NOT_FOUND', 'Size not found.')
    const body = await ctx.body<{ label?: string; sortOrder?: number | null }>()
    const c = new Checks()
    const label = c.text(body, 'label', { required: true, max: 20 }).toUpperCase()
    c.throwIfAny()
    if (ctx.db.sizes.some((s) => s.id !== size.id && s.label.toUpperCase() === label)) throw conflict('SIZE_EXISTS', `The size ${label} already exists.`)
    size.label = label
    if (isNum(body.sortOrder)) size.sortOrder = body.sortOrder
    for (const p of ctx.db.products) for (const v of p.variants) if (v.sizeId === size.id) v.sizeLabel = label
    return size
  }),

  route('delete', '/admin/sizes/:id', 'admin', (ctx) => {
    const size = ctx.db.sizes.find((s) => s.id === ctx.id())
    if (!size) throw notFound('SIZE_NOT_FOUND', 'Size not found.')
    if (ctx.db.products.some((p) => p.variants.some((v) => v.sizeId === size.id))) throw conflict('SIZE_IN_USE', 'This size is used by product variants.')
    ctx.db.sizes = ctx.db.sizes.filter((s) => s.id !== size.id)
    return null
  }),

  route('get', '/admin/colors', 'admin', (ctx) => [...ctx.db.colors].sort(by((c) => c.name))),

  route('post', '/admin/colors', 'admin', async (ctx) => {
    const body = await ctx.body<{ name?: string; hexCode?: string }>()
    const c = new Checks()
    const name = c.text(body, 'name', { required: true, max: 60 })
    const hex = c.text(body, 'hexCode', { required: true })
    if (hex && !/^#[0-9A-Fa-f]{6}$/.test(hex)) c.add('hexCode', 'must be a colour like #C0392B')
    c.throwIfAny()
    if (ctx.db.colors.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw conflict('COLOR_EXISTS', `The colour ${name} already exists.`)
    const color = { id: nextId(ctx.db, 'color'), name, hexCode: hex.toUpperCase() }
    ctx.db.colors.push(color)
    return created(color)
  }),

  route('put', '/admin/colors/:id', 'admin', async (ctx) => {
    const color = ctx.db.colors.find((x) => x.id === ctx.id())
    if (!color) throw notFound('COLOR_NOT_FOUND', 'Colour not found.')
    const body = await ctx.body<{ name?: string; hexCode?: string }>()
    const c = new Checks()
    const name = c.text(body, 'name', { required: true, max: 60 })
    const hex = c.text(body, 'hexCode', { required: true })
    if (hex && !/^#[0-9A-Fa-f]{6}$/.test(hex)) c.add('hexCode', 'must be a colour like #C0392B')
    c.throwIfAny()
    if (ctx.db.colors.some((x) => x.id !== color.id && x.name.toLowerCase() === name.toLowerCase())) throw conflict('COLOR_EXISTS', `The colour ${name} already exists.`)
    color.name = name
    color.hexCode = hex.toUpperCase()
    for (const p of ctx.db.products) for (const v of p.variants) if (v.colorId === color.id) Object.assign(v, { colorName: name, colorHex: color.hexCode })
    return color
  }),

  route('delete', '/admin/colors/:id', 'admin', (ctx) => {
    const color = ctx.db.colors.find((x) => x.id === ctx.id())
    if (!color) throw notFound('COLOR_NOT_FOUND', 'Colour not found.')
    if (ctx.db.products.some((p) => p.variants.some((v) => v.colorId === color.id))) throw conflict('COLOR_IN_USE', 'This colour is used by product variants.')
    ctx.db.colors = ctx.db.colors.filter((x) => x.id !== color.id)
    return null
  }),
]

// ---- products --------------------------------------------------------------------------------------------------------

interface VariantBody {
  sizeId?: number
  colorId?: number
  sku?: string | null
  priceOverride?: number | null
  active?: boolean
  initialStock?: number | null
  lowStockThreshold?: number | null
}

interface ProductBody {
  name?: string
  slug?: string | null
  skuBase?: string | null
  description?: string | null
  fabric?: string | null
  careInstructions?: string | null
  categoryId?: number
  mrp?: number
  salePrice?: number
  status?: string
  featured?: boolean
  festive?: boolean
  newArrival?: boolean
  version?: number | null
  variants?: VariantBody[]
}

function productFields(db: Db, body: ProductBody) {
  const c = new Checks()
  const name = c.text(body, 'name', { required: true, max: 200 })
  const description = blankToUndefined(body.description)
  if (description && description.length > 10000) c.add('description', 'size must be at most 10000')
  const fabric = blankToUndefined(body.fabric)
  if (fabric && fabric.length > 150) c.add('fabric', 'size must be at most 150')
  const care = blankToUndefined(body.careInstructions)
  if (care && care.length > 2000) c.add('careInstructions', 'size must be at most 2000')
  if (!isNum(body.categoryId)) c.add('categoryId', 'must not be null')
  if (!isNum(body.mrp) || body.mrp <= 0) c.add('mrp', 'must be greater than 0')
  if (!isNum(body.salePrice) || body.salePrice <= 0) c.add('salePrice', 'must be greater than 0')
  if (!body.status || !PRODUCT_STATUSES.includes(body.status)) c.add('status', 'must be one of DRAFT, ACTIVE, ARCHIVED')
  c.throwIfAny()
  const category = db.categories.find((x) => x.id === body.categoryId)
  if (!category) throw notFound('CATEGORY_NOT_FOUND', 'Category not found.')
  if ((body.salePrice as number) > (body.mrp as number)) throw badRequest('INVALID_PRICE', 'The sale price cannot be higher than the MRP.')
  const mrp = body.mrp as number
  const salePrice = body.salePrice as number
  return {
    name,
    description,
    fabric,
    careInstructions: care,
    category,
    mrp,
    salePrice,
    discountPct: Math.round(((mrp - salePrice) / mrp) * 10000) / 100,
    status: body.status as AdminProduct['status'],
    featured: body.featured === true,
    festive: body.festive === true,
    newArrival: body.newArrival === true,
  }
}

function variantSku(skuBase: string, sizeLabel: string, colorName: string): string {
  return `${skuBase}-${sizeLabel}-${colorName.toUpperCase().replace(/\s+/g, '-')}`
}

function skuTaken(db: Db, sku: string, exceptVariantId?: number): boolean {
  return db.products.some((p) => p.variants.some((v) => v.id !== exceptVariantId && v.sku.toUpperCase() === sku.toUpperCase()))
}

function buildVariant(db: Db, product: Pick<AdminProduct, 'skuBase' | 'mrp'>, input: VariantBody): { variant: ProductVariant; stock: number } {
  const size = db.sizes.find((s) => s.id === input.sizeId)
  if (!size) throw notFound('SIZE_NOT_FOUND', 'Size not found.')
  const color = db.colors.find((x) => x.id === input.colorId)
  if (!color) throw notFound('COLOR_NOT_FOUND', 'Colour not found.')
  if (isNum(input.priceOverride) && input.priceOverride > product.mrp) throw badRequest('INVALID_PRICE', 'A variant price cannot be higher than the MRP.')
  const sku = (blankToUndefined(input.sku) ?? variantSku(product.skuBase, size.label, color.name)).toUpperCase()
  if (!/^[A-Z0-9-]{3,80}$/.test(sku)) throw badRequest('INVALID_SKU', 'A SKU may only contain letters, digits and hyphens.')
  if (skuTaken(db, sku)) throw conflict('SKU_TAKEN', `The SKU ${sku} is already used.`)
  const stock = isNum(input.initialStock) && input.initialStock > 0 ? Math.floor(input.initialStock) : 0
  const variant: ProductVariant = {
    id: nextId(db, 'variant'),
    sku,
    sizeId: size.id,
    sizeLabel: size.label,
    colorId: color.id,
    colorName: color.name,
    colorHex: color.hexCode,
    priceOverride: isNum(input.priceOverride) ? input.priceOverride : undefined,
    active: input.active !== false,
    onHand: 0,
    reserved: 0,
    available: 0,
    lowStockThreshold: isNum(input.lowStockThreshold) ? input.lowStockThreshold : undefined,
  }
  // `initialStock` is applied through changeStock afterwards so the ledger gets its 'Initial stock' row.
  return { variant, stock }
}

function applyInitialStock(db: Db, built: { variant: ProductVariant; stock: number }, actorId: number): void {
  if (built.stock > 0) changeStock(db, built.variant.id, built.stock, 'ADJUST', { note: 'Initial stock', actorId })
}

function findProduct(ctx: Ctx): AdminProduct {
  const product = ctx.db.products.find((p) => p.id === ctx.id())
  if (!product) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.')
  return product
}

/** Child-table changes (variants, images) only move `updatedAt`; the `@Version` of the products row changes on PUT and status PATCH. */
function touch(product: AdminProduct, bumpVersion = false): void {
  product.updatedAt = iso()
  if (bumpVersion) product.version += 1
}

function requireActiveVariant(product: Pick<AdminProduct, 'variants'> & { status: string }): void {
  if (product.status === 'ACTIVE' && !product.variants.some((v) => v.active)) {
    throw business('PRODUCT_NEEDS_VARIANT', 'An active product needs at least one active variant.')
  }
}

const categoryCode = (name: string) => name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X')

export const productHandlers = [
  route('get', '/admin/products', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const status = ctx.str('status')
    if (status && !PRODUCT_STATUSES.includes(status)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'status'.`)
    const categoryId = ctx.str('categoryId') ? ctx.int('categoryId', 0) : 0
    const { page, size } = ctx.paging()
    const rows = ctx.db.products
      .filter((p) => !q || [p.name, p.slug, p.skuBase, ...p.variants.map((v) => v.sku)].some((t) => t.toLowerCase().includes(q)))
      .filter((p) => !status || p.status === status)
      .filter((p) => !categoryId || p.categoryId === categoryId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)
      .map((p) => productListItem(ctx.db, p))
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/products/:id', 'admin', (ctx) => productView(ctx.db, findProduct(ctx))),

  route('post', '/admin/products', 'admin', async (ctx) => {
    const body = await ctx.body<ProductBody>()
    const f = productFields(ctx.db, body)
    const requestedSlug = blankToUndefined(body.slug)
    if (['suggest', 'filters'].includes(requestedSlug ?? '')) throw badRequest('INVALID_SLUG', 'That slug is reserved.')
    const slug = requestedSlug ? slugify(requestedSlug) : uniqueSlug(slugify(f.name), (s) => ctx.db.products.some((p) => p.slug === s))
    if (requestedSlug && ctx.db.products.some((p) => p.slug === slug)) throw conflict('SLUG_TAKEN', 'That slug is already used by another product.')
    let skuBase = blankToUndefined(body.skuBase)?.toUpperCase()
    if (skuBase) {
      if (!/^[A-Z0-9-]{3,40}$/.test(skuBase)) throw badRequest('INVALID_SKU', 'A SKU base is 3 to 40 characters of A-Z, 0-9 and hyphens.')
      if (ctx.db.products.some((p) => p.skuBase === skuBase)) throw conflict('SKU_TAKEN', `The SKU base ${skuBase} is already used.`)
    } else {
      do skuBase = `MD-${categoryCode(f.category.name)}-${Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0')}`
      while (ctx.db.products.some((p) => p.skuBase === skuBase))
    }
    const at = iso()
    const variantInputs = body.variants ?? []
    const seen = new Set<string>()
    for (const v of variantInputs) {
      const key = `${v.sizeId}:${v.colorId}`
      if (seen.has(key)) throw badRequest('DUPLICATE_VARIANT', 'The same size and colour appear twice.')
      seen.add(key)
    }
    const product: AdminProduct = {
      id: nextId(ctx.db, 'product'),
      name: f.name,
      slug,
      skuBase,
      description: f.description,
      fabric: f.fabric,
      careInstructions: f.careInstructions,
      categoryId: f.category.id,
      mrp: f.mrp,
      salePrice: f.salePrice,
      discountPct: f.discountPct,
      status: f.status,
      featured: f.featured,
      festive: f.festive,
      newArrival: f.newArrival,
      soldCount: 0,
      reviewCount: 0,
      version: 0,
      createdAt: at,
      updatedAt: at,
      images: [],
      variants: [],
    }
    const built = variantInputs.map((v) => buildVariant(ctx.db, product, v))
    product.variants = built.map((b) => b.variant)
    requireActiveVariant(product)
    ctx.db.products.push(product)
    for (const b of built) applyInitialStock(ctx.db, b, ctx.user.id)
    return created(productView(ctx.db, product))
  }),

  route('put', '/admin/products/:id', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const body = await ctx.body<ProductBody>()
    const f = productFields(ctx.db, body)
    if (isNum(body.version) && body.version !== product.version) throw conflict('STALE_PRODUCT', 'This product was changed by someone else. Reload it and try again.')
    const requestedSlug = blankToUndefined(body.slug)
    if (requestedSlug && slugify(requestedSlug) !== product.slug) {
      const slug = slugify(requestedSlug)
      if (ctx.db.products.some((p) => p.slug === slug && p.id !== product.id)) throw conflict('SLUG_TAKEN', 'That slug is already used by another product.')
      product.slug = slug
    }
    if (f.status === 'ACTIVE') requireActiveVariant({ status: 'ACTIVE', variants: product.variants })
    Object.assign(product, {
      name: f.name,
      description: f.description,
      fabric: f.fabric,
      careInstructions: f.careInstructions,
      categoryId: f.category.id,
      mrp: f.mrp,
      salePrice: f.salePrice,
      discountPct: f.discountPct,
      status: f.status,
      featured: f.featured,
      festive: f.festive,
      newArrival: f.newArrival,
    })
    touch(product, true)
    return productView(ctx.db, product)
  }),

  route('patch', '/admin/products/:id/status', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const body = await ctx.body<{ status?: string }>()
    if (!body.status || !PRODUCT_STATUSES.includes(body.status)) throw invalid({ field: 'status', message: 'must be one of DRAFT, ACTIVE, ARCHIVED' })
    requireActiveVariant({ status: body.status, variants: product.variants })
    product.status = body.status as AdminProduct['status']
    touch(product, true)
    return productView(ctx.db, product)
  }),

  route('delete', '/admin/products/:id', 'admin', (ctx) => {
    const product = findProduct(ctx)
    const ordered = ctx.db.orders.some((o) => o.order.items.some((i) => i.productId === product.id))
    if (ordered) {
      product.status = 'ARCHIVED'
      touch(product, true)
      return { id: product.id, deleted: false, archived: true }
    }
    const variantIds = new Set(product.variants.map((v) => v.id))
    ctx.db.products = ctx.db.products.filter((p) => p.id !== product.id)
    ctx.db.movements = ctx.db.movements.filter((m) => !variantIds.has(m.variantId))
    ctx.db.reviews = ctx.db.reviews.filter((r) => r.productId !== product.id)
    for (const c of ctx.db.collections) c.productIds = c.productIds.filter((id) => id !== product.id)
    return { id: product.id, deleted: true, archived: false }
  }),

  route('post', '/admin/products/:id/variants', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const body = await ctx.body<VariantBody>()
    const c = new Checks()
    if (!isNum(body.sizeId)) c.add('sizeId', 'must not be null')
    if (!isNum(body.colorId)) c.add('colorId', 'must not be null')
    c.throwIfAny()
    if (product.variants.some((v) => v.sizeId === body.sizeId && v.colorId === body.colorId)) throw conflict('VARIANT_EXISTS', 'This size and colour combination already exists.')
    const built = buildVariant(ctx.db, product, body)
    product.variants.push(built.variant)
    applyInitialStock(ctx.db, built, ctx.user.id)
    touch(product)
    return created(productView(ctx.db, product))
  }),

  route('put', '/admin/products/:id/variants/:variantId', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const variant = product.variants.find((v) => v.id === ctx.id('variantId'))
    if (!variant) throw notFound('VARIANT_NOT_FOUND', 'Variant not found.')
    const body = await ctx.body<{ sku?: string | null; priceOverride?: number | null; active?: boolean | null; lowStockThreshold?: number | null }>()
    const sku = blankToUndefined(body.sku)?.toUpperCase()
    if (sku && sku !== variant.sku) {
      if (!/^[A-Z0-9-]{3,80}$/.test(sku)) throw badRequest('INVALID_SKU', 'A SKU may only contain letters, digits and hyphens.')
      if (skuTaken(ctx.db, sku, variant.id)) throw conflict('SKU_TAKEN', `The SKU ${sku} is already used.`)
      variant.sku = sku
    }
    if (isNum(body.priceOverride) && body.priceOverride > product.mrp) throw badRequest('INVALID_PRICE', 'A variant price cannot be higher than the MRP.')
    variant.priceOverride = isNum(body.priceOverride) ? body.priceOverride : undefined
    variant.lowStockThreshold = isNum(body.lowStockThreshold) ? body.lowStockThreshold : undefined
    if (typeof body.active === 'boolean') variant.active = body.active
    touch(product)
    return productView(ctx.db, product)
  }),

  route('delete', '/admin/products/:id/variants/:variantId', 'admin', (ctx) => {
    const product = findProduct(ctx)
    const variant = product.variants.find((v) => v.id === ctx.id('variantId'))
    if (!variant) throw notFound('VARIANT_NOT_FOUND', 'Variant not found.')
    variant.active = false
    touch(product)
    return productView(ctx.db, product)
  }),

  // ---- images (literal sub-paths first, then the :imageId routes) -----------------------------------------------------

  route('post', '/admin/products/:id/images', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const form = await ctx.form()
    const files = [...form.getAll('files'), ...form.getAll('file')].filter((f): f is File => typeof f !== 'string')
    if (files.length === 0) throw badRequest('IMAGE_EMPTY', 'Choose at least one image.')
    if (files.length > 10) throw badRequest('TOO_MANY_FILES', 'Upload at most 10 images at a time.')
    if (product.images.length + files.length > 20) throw business('TOO_MANY_IMAGES', 'A product can have at most 20 images.')
    const colorRaw = form.get('colorId')
    const colorId = colorRaw ? Number(colorRaw) : undefined
    if (colorId !== undefined && !ctx.db.colors.some((x) => x.id === colorId)) throw notFound('COLOR_NOT_FOUND', 'Colour not found.')
    const altText = blankToUndefined(form.get('altText'))
    const wantsPrimary = form.get('primary') === 'true'
    for (const file of files) {
      const asset = await storeUpload(ctx.db, file, 'products', altText)
      pushImage(ctx.db, product, asset.url, { colorId, altText, mediaAssetId: asset.id, primary: wantsPrimary && file === files[0] })
    }
    touch(product)
    return created(productView(ctx.db, product))
  }),

  route('post', '/admin/products/:id/images/attach', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const body = await ctx.body<{ mediaAssetId?: number; colorId?: number | null; altText?: string | null; primary?: boolean }>()
    const asset = ctx.db.media.find((m) => m.id === body.mediaAssetId)
    if (!asset) throw notFound('MEDIA_NOT_FOUND', 'Media asset not found.')
    if (isNum(body.colorId) && !ctx.db.colors.some((x) => x.id === body.colorId)) throw notFound('COLOR_NOT_FOUND', 'Colour not found.')
    if (product.images.length >= 20) throw business('TOO_MANY_IMAGES', 'A product can have at most 20 images.')
    pushImage(ctx.db, product, asset.url, { colorId: isNum(body.colorId) ? body.colorId : undefined, altText: blankToUndefined(body.altText) ?? asset.altText, mediaAssetId: asset.id, primary: body.primary === true })
    touch(product)
    return created(productView(ctx.db, product))
  }),

  route('put', '/admin/products/:id/images/order', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const body = await ctx.body<{ imageIds?: number[] }>()
    const ids = body.imageIds ?? []
    const known = product.images.map((i) => i.id).sort((a, b) => a - b)
    if (ids.length !== known.length || [...ids].sort((a, b) => a - b).some((id, i) => id !== known[i])) {
      throw badRequest('INVALID_ORDER', 'List every image of the product exactly once.')
    }
    ids.forEach((id, index) => {
      const image = product.images.find((i) => i.id === id)
      if (image) image.sortOrder = index
    })
    touch(product)
    return productView(ctx.db, product)
  }),

  route('patch', '/admin/products/:id/images/:imageId', 'admin', async (ctx) => {
    const product = findProduct(ctx)
    const image = product.images.find((i) => i.id === ctx.id('imageId'))
    if (!image) throw notFound('IMAGE_NOT_FOUND', 'Image not found.')
    const body = await ctx.body<{ altText?: string; colorId?: number; clearColor?: boolean; primary?: boolean; sortOrder?: number }>()
    if (typeof body.altText === 'string') image.altText = body.altText.trim() || undefined
    if (body.clearColor) image.colorId = undefined
    else if (isNum(body.colorId)) {
      if (!ctx.db.colors.some((x) => x.id === body.colorId)) throw notFound('COLOR_NOT_FOUND', 'Colour not found.')
      image.colorId = body.colorId
    }
    if (isNum(body.sortOrder)) image.sortOrder = body.sortOrder
    if (body.primary === true) for (const i of product.images) i.primary = i.id === image.id
    touch(product)
    return productView(ctx.db, product)
  }),

  route('delete', '/admin/products/:id/images/:imageId', 'admin', (ctx) => {
    const product = findProduct(ctx)
    const image = product.images.find((i) => i.id === ctx.id('imageId'))
    if (!image) throw notFound('IMAGE_NOT_FOUND', 'Image not found.')
    product.images = product.images.filter((i) => i.id !== image.id)
    if (image.primary && product.images.length > 0) [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0].primary = true
    // The library copy goes too when nothing else uses the file (uploads only; bundled placeholders stay).
    if (image.url.startsWith('/media/') && !urlUsed(ctx.db, image.url)) ctx.db.media = ctx.db.media.filter((m) => m.url !== image.url)
    touch(product)
    return productView(ctx.db, product)
  }),
]

function pushImage(db: Db, product: AdminProduct, url: string, o: { colorId?: number; altText?: string; mediaAssetId?: number; primary?: boolean }): ProductImage {
  const image: ProductImage = {
    id: nextId(db, 'image'),
    url,
    altText: o.altText,
    colorId: o.colorId,
    mediaAssetId: o.mediaAssetId,
    sortOrder: Math.max(-1, ...product.images.map((i) => i.sortOrder)) + 1,
    primary: product.images.length === 0 || o.primary === true,
  }
  if (image.primary) for (const i of product.images) i.primary = false
  product.images.push(image)
  return image
}

/** True while a product image, category, banner, collection, testimonial or setting still uses the URL (MEDIA_IN_USE). */
export function urlUsed(db: Db, url: string): boolean {
  return (
    db.products.some((p) => p.images.some((i) => i.url === url)) ||
    db.categories.some((c) => c.imageUrl === url) ||
    db.banners.some((b) => b.imageUrl === url || b.mobileImageUrl === url) ||
    db.collections.some((c) => c.imageUrl === url) ||
    db.testimonials.some((t) => t.avatarUrl === url) ||
    Object.values(db.settings).some((v) => v === url)
  )
}

// ---- inventory -------------------------------------------------------------------------------------------------------

export const inventoryHandlers = [
  route('get', '/admin/inventory', 'admin', (ctx) => {
    const q = ctx.str('q').toLowerCase()
    const lowOnly = ctx.str('lowStock') === 'true'
    const { page, size } = ctx.paging()
    const rows = ctx.db.products
      .flatMap((p) => p.variants.map((v) => ({ p, v })))
      .filter(({ p, v }) => !q || [p.name, p.skuBase, v.sku].some((t) => t.toLowerCase().includes(q)))
      .map(({ p, v }) => inventoryRow(ctx.db, p, v))
      .filter((r) => !lowOnly || r.lowStock)
      .sort(by((r) => r.productName, (r) => r.sku))
    return pageOf(rows, page, size)
  }),

  route('get', '/admin/inventory/low-stock', 'admin', (ctx) => {
    const { page, size } = ctx.paging()
    const rows = ctx.db.products
      .flatMap((p) => p.variants.filter((v) => v.active).map((v) => inventoryRow(ctx.db, p, v)))
      .filter((r) => r.lowStock)
      .sort(by((r) => r.available, (r) => r.productName))
    return pageOf(rows, page, size)
  }),

  route('patch', '/admin/inventory/:variantId', 'admin', async (ctx) => {
    const found = findVariant(ctx.db, ctx.id('variantId'))
    if (!found) throw notFound('VARIANT_NOT_FOUND', 'Variant not found.')
    const body = await ctx.body<{ delta?: number; reason?: string }>()
    const reason = (body.reason ?? '').trim()
    if (!reason) throw invalid({ field: 'reason', message: 'must not be blank' })
    if (reason.length > 255) throw invalid({ field: 'reason', message: 'size must be at most 255' })
    if (!isNum(body.delta) || !Number.isInteger(body.delta) || body.delta === 0) throw badRequest('INVALID_DELTA', 'The change must be a whole number other than zero.')
    changeStock(ctx.db, found.variant.id, body.delta, 'ADJUST', { note: reason, actorId: ctx.user.id })
    return inventoryRow(ctx.db, found.product, found.variant)
  }),

  route('get', '/admin/inventory/:variantId/movements', 'admin', (ctx) => {
    const variantId = ctx.id('variantId')
    if (!findVariant(ctx.db, variantId)) throw notFound('VARIANT_NOT_FOUND', 'Variant not found.')
    const { page, size } = ctx.paging()
    const rows = ctx.db.movements.filter((m) => m.variantId === variantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    return pageOf(rows, page, size)
  }),
]

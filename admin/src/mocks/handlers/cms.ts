/** SUPER_ADMIN content editors and settings (docs/api/cms.md) plus the public /site/config the theme preview reads. */
import type { Banner, BannerPlacement } from '../../features/banners/api'
import type { MenuGroup, MenuItem } from '../../features/menus/api'
import { sanitizePreviewHtml } from '../../features/pages/sanitize'
import { linkUrlError, mediaUrlError } from '../../features/settings/shared/validators'
import { validateSetting } from '../../features/settings/logic'
import type { SettingItem, SettingValue } from '../../features/settings/types'
import { contrastRatio, isHex, TOKENS, type Palette } from '../../features/theme/contrast'
import type { Db } from '../db'
import { iso } from '../domain'
import { badRequest, conflict, invalid, notFound } from '../errors'
import { nextId } from '../ids'
import { created, route, type Ctx } from '../mockHttp'
import { bool, DEF_BY_KEY, num, settingsView, text } from '../settingsCatalog'
import { Checks, blankToUndefined, by, isNum, slugify, uniqueSlug } from '../util'
import { bannerView, collectionView } from '../views'

// ---- public site config ----------------------------------------------------------------------------------------------

export function siteConfig(db: Db) {
  const s = db.settings
  const menus: Record<MenuGroup, { label: string; url: string; openInNewTab: boolean }[]> = { HEADER: [], FOOTER_SHOP: [], FOOTER_HELP: [], FOOTER_COMPANY: [], SOCIAL: [] }
  for (const item of [...db.menus].filter((m) => m.active).sort(by((m) => m.sortOrder, (m) => m.id))) {
    menus[item.menu].push({ label: item.label, url: item.url, openInNewTab: item.openInNewTab })
  }
  return {
    brand: { name: text(s, 'brand.name'), tagline: text(s, 'brand.tagline'), logoUrl: text(s, 'brand.logoUrl'), faviconUrl: text(s, 'brand.faviconUrl') },
    theme: { colors: s['theme.colors'] },
    announcement: { enabled: bool(s, 'announcement.enabled'), text: text(s, 'announcement.text'), link: text(s, 'announcement.link') },
    menus,
    contact: { email: text(s, 'contact.email'), phone: text(s, 'contact.phone'), address: text(s, 'contact.address') },
    social: {
      instagram: text(s, 'social.instagram'),
      facebook: text(s, 'social.facebook'),
      pinterest: text(s, 'social.pinterest'),
      youtube: text(s, 'social.youtube'),
      whatsapp: text(s, 'social.whatsapp'),
    },
    seo: { defaultTitle: text(s, 'seo.defaultTitle'), defaultDescription: text(s, 'seo.defaultDescription') },
    newsletter: { title: text(s, 'newsletter.title'), subtitle: text(s, 'newsletter.subtitle') },
    business: {
      cod: { enabled: bool(s, 'cod.enabled'), fee: num(s, 'cod.fee'), maxOrderAmount: num(s, 'cod.maxOrderAmount') },
      shipping: { freeThreshold: num(s, 'shipping.freeThreshold'), flatRate: num(s, 'shipping.flatRate') },
      payments: { onlineEnabled: bool(s, 'payments.online.enabled') },
      tax: { pricesInclusive: bool(s, 'tax.pricesInclusive'), gstRatePercent: num(s, 'tax.gstRatePercent') },
      returns: { windowDays: num(s, 'returns.windowDays') },
    },
  }
}

export const siteHandlers = [
  route('get', '/site/config', 'public', (ctx) => siteConfig(ctx.db)),
  route('get', '/pages/:slug', 'public', (ctx) => {
    const page = ctx.db.pages.find((p) => p.slug === ctx.params.slug && p.published)
    if (!page) throw notFound('NOT_FOUND', 'Page not found.')
    return { slug: page.slug, title: page.title, bodyHtml: page.bodyHtml, seoTitle: page.seoTitle, seoDescription: page.seoDescription, updatedAt: page.updatedAt }
  }),
]

// ---- settings --------------------------------------------------------------------------------------------------------

function checkSetting(key: string, value: unknown): string | null {
  const def = DEF_BY_KEY.get(key)
  if (!def) return 'Unknown setting'
  if (def.type === 'JSON') return null
  const { group: _group, ...rest } = def
  void _group
  const item: SettingItem = { ...rest, value: null }
  if (def.type === 'BOOLEAN') return typeof value === 'boolean' ? null : 'Must be true or false'
  if (def.type === 'NUMBER' || def.type === 'INTEGER') return typeof value === 'number' ? validateSetting(item, String(value)) : 'Must be a number'
  if (typeof value !== 'string') return 'Must be text'
  return validateSetting(item, value)
}

function paletteErrors(colors: Record<string, unknown>): { field: string; message: string }[] {
  return TOKENS.filter((t) => typeof colors[t] !== 'string' || !isHex(colors[t] as string)).map((t) => ({ field: t, message: 'must be a colour like #RRGGBB' }))
}

function themeView(colors: Palette) {
  const charcoalOnWhite = contrastRatio(colors.charcoal, colors.white)
  const charcoalOnBeige = contrastRatio(colors.charcoal, colors.beige)
  return {
    colors,
    contrast: {
      charcoalOnWhite,
      charcoalOnBeige,
      mutedOnWhite: contrastRatio(colors.muted, colors.white),
      mutedOnBeige: contrastRatio(colors.muted, colors.beige),
      minimumRecommended: 4.5,
      passesAA: charcoalOnWhite >= 4.5 && charcoalOnBeige >= 4.5,
    },
  }
}

function normalisedPalette(input: Record<string, unknown>): Palette {
  return Object.fromEntries(TOKENS.map((t) => [t, String(input[t]).toUpperCase()])) as Palette
}

export const settingsHandlers = [
  route('get', '/admin/settings', 'super', (ctx) => settingsView(ctx.db.settings)),

  route('put', '/admin/settings', 'super', async (ctx) => {
    const body = await ctx.body<{ values?: Record<string, unknown> }>()
    const values = body.values
    if (!values || typeof values !== 'object') throw invalid({ field: 'values', message: 'must not be null' })
    const errors: { field: string; message: string }[] = []
    const next: Record<string, SettingValue> = {}
    for (const [key, value] of Object.entries(values)) {
      if (key === 'theme.colors' && value && typeof value === 'object') {
        const bad = paletteErrors(value as Record<string, unknown>)
        if (bad.length > 0) errors.push({ field: key, message: bad.map((b) => b.field).join(', ') + ': must be a colour like #RRGGBB' })
        else next[key] = normalisedPalette(value as Record<string, unknown>)
        continue
      }
      const message = checkSetting(key, value)
      if (message) errors.push({ field: key, message })
      else if (key === 'payments.online.enabled' && value === true) errors.push({ field: key, message: 'Online payments are not connected yet' })
      else next[key] = typeof value === 'string' ? value.trim() : (value as SettingValue)
    }
    if (errors.length > 0) throw invalid(...errors)
    Object.assign(ctx.db.settings, next)
    return settingsView(ctx.db.settings)
  }),

  route('get', '/admin/cms/theme', 'super', (ctx) => themeView(ctx.db.settings['theme.colors'] as Palette)),

  route('put', '/admin/cms/theme', 'super', async (ctx) => {
    const body = await ctx.body()
    const bad = paletteErrors(body)
    if (bad.length > 0) throw invalid(...bad)
    const colors = normalisedPalette(body)
    ctx.db.settings['theme.colors'] = colors
    return themeView(colors)
  }),
]

// ---- shared helpers for the list editors -----------------------------------------------------------------------------

/** `PUT .../reorder`: the complete ordered id list; a missing, extra or duplicate id is 400 on field `ids`. */
function reorderIds(current: { id: number }[], ids: unknown): number[] {
  const list = Array.isArray(ids) ? (ids as unknown[]).filter(isNum) : []
  const want = [...current.map((r) => r.id)].sort((a, b) => a - b)
  if (!Array.isArray(ids) || list.length !== want.length || [...list].sort((a, b) => a - b).some((id, i) => id !== want[i])) {
    throw invalid({ field: 'ids', message: 'must list every item exactly once' })
  }
  return list
}

function mediaCheck(c: Checks, field: string, value: string | undefined): void {
  if (!value) return
  const m = mediaUrlError(value)
  if (m) c.add(field, m)
}

function linkCheck(c: Checks, field: string, value: string | undefined): void {
  if (!value) return
  const m = linkUrlError(value)
  if (m) c.add(field, m)
}

// ---- banners ---------------------------------------------------------------------------------------------------------

const PLACEMENTS: BannerPlacement[] = ['HERO', 'FESTIVE', 'PROMO']
const POSITIONS = ['LEFT', 'CENTER', 'RIGHT']

interface BannerBody {
  placement?: BannerPlacement
  title?: string | null
  subtitle?: string | null
  cta1Label?: string | null
  cta1Url?: string | null
  cta2Label?: string | null
  cta2Url?: string | null
  imageUrl?: string
  mobileImageUrl?: string | null
  textPosition?: string | null
  sortOrder?: number | null
  active?: boolean | null
  startsAt?: string | null
  endsAt?: string | null
}

function bannerFields(body: BannerBody) {
  const c = new Checks()
  if (!body.placement || !PLACEMENTS.includes(body.placement)) c.add('placement', 'must be HERO, FESTIVE or PROMO')
  const imageUrl = c.text(body, 'imageUrl', { required: true, max: 500 })
  mediaCheck(c, 'imageUrl', imageUrl)
  const mobile = blankToUndefined(body.mobileImageUrl)
  mediaCheck(c, 'mobileImageUrl', mobile)
  const title = c.text(body, 'title', { max: 200 })
  const subtitle = c.text(body, 'subtitle', { max: 400 })
  const cta1Label = c.text(body, 'cta1Label', { max: 60 })
  const cta2Label = c.text(body, 'cta2Label', { max: 60 })
  const cta1Url = blankToUndefined(body.cta1Url)
  const cta2Url = blankToUndefined(body.cta2Url)
  linkCheck(c, 'cta1Url', cta1Url)
  linkCheck(c, 'cta2Url', cta2Url)
  if (body.textPosition && !POSITIONS.includes(body.textPosition)) c.add('textPosition', 'must be LEFT, CENTER or RIGHT')
  const startsAt = blankToUndefined(body.startsAt)
  const endsAt = blankToUndefined(body.endsAt)
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) c.add('endsAt', 'must be after the start')
  c.throwIfAny()
  return {
    placement: body.placement as BannerPlacement,
    title: title || undefined,
    subtitle: subtitle || undefined,
    cta1Label: cta1Label || undefined,
    cta1Url,
    cta2Label: cta2Label || undefined,
    cta2Url,
    imageUrl,
    mobileImageUrl: mobile,
    startsAt,
    endsAt,
  }
}

type BannerRow = Db['banners'][number]

function placementSorted(db: Db, placement: BannerPlacement): BannerRow[] {
  return db.banners.filter((b) => b.placement === placement).sort(by((b) => b.sortOrder, (b) => b.id))
}

function findBanner(ctx: Ctx): BannerRow {
  const banner = ctx.db.banners.find((b) => b.id === ctx.id())
  if (!banner) throw notFound('NOT_FOUND', 'Banner not found.')
  return banner
}

export const bannerHandlers = [
  route('get', '/admin/cms/banners', 'super', (ctx): Banner[] => {
    const placement = ctx.str('placement')
    if (placement && !PLACEMENTS.includes(placement as BannerPlacement)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'placement'.`)
    return [...ctx.db.banners]
      .filter((b) => !placement || b.placement === placement)
      .sort(by((b) => b.placement, (b) => b.sortOrder, (b) => b.id))
      .map((b) => bannerView(b))
  }),

  route('put', '/admin/cms/banners/reorder', 'super', async (ctx) => {
    const body = await ctx.body<{ placement?: BannerPlacement; ids?: number[] }>()
    if (!body.placement || !PLACEMENTS.includes(body.placement)) throw invalid({ field: 'placement', message: 'must be HERO, FESTIVE or PROMO' })
    const current = placementSorted(ctx.db, body.placement)
    const ids = reorderIds(current, body.ids)
    ids.forEach((id, i) => {
      const b = current.find((x) => x.id === id)
      if (b) {
        b.sortOrder = (i + 1) * 10
        b.updatedAt = iso()
      }
    })
    return placementSorted(ctx.db, body.placement).map((b) => bannerView(b))
  }),

  route('get', '/admin/cms/banners/:id', 'super', (ctx) => bannerView(findBanner(ctx))),

  route('post', '/admin/cms/banners', 'super', async (ctx) => {
    const body = await ctx.body<BannerBody>()
    const f = bannerFields(body)
    const at = iso()
    const row: BannerRow = {
      id: nextId(ctx.db, 'banner'),
      ...f,
      textPosition: (body.textPosition as BannerRow['textPosition']) ?? 'LEFT',
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : Math.max(0, ...placementSorted(ctx.db, f.placement).map((b) => b.sortOrder)) + 10,
      active: body.active !== false,
      createdAt: at,
      updatedAt: at,
    }
    ctx.db.banners.push(row)
    return created(bannerView(row))
  }),

  route('put', '/admin/cms/banners/:id', 'super', async (ctx) => {
    const row = findBanner(ctx)
    const body = await ctx.body<BannerBody>()
    const f = bannerFields(body)
    Object.assign(row, f, {
      textPosition: (body.textPosition as BannerRow['textPosition']) ?? row.textPosition,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : row.sortOrder,
      active: typeof body.active === 'boolean' ? body.active : row.active,
      updatedAt: iso(),
    })
    return bannerView(row)
  }),

  route('delete', '/admin/cms/banners/:id', 'super', (ctx) => {
    const row = findBanner(ctx)
    ctx.db.banners = ctx.db.banners.filter((b) => b.id !== row.id)
    return null
  }),
]

// ---- homepage sections -----------------------------------------------------------------------------------------------

export const sectionHandlers = [
  route('get', '/admin/cms/sections', 'super', (ctx) => [...ctx.db.sections].sort(by((s) => s.sortOrder, (s) => s.id))),

  route('put', '/admin/cms/sections/reorder', 'super', async (ctx) => {
    const body = await ctx.body<{ ids?: number[] }>()
    const sorted = [...ctx.db.sections].sort(by((s) => s.sortOrder, (s) => s.id))
    const ids = reorderIds(sorted, body.ids)
    ids.forEach((id, i) => {
      const s = ctx.db.sections.find((x) => x.id === id)
      if (s) {
        s.sortOrder = (i + 1) * 10
        s.updatedAt = iso()
      }
    })
    return [...ctx.db.sections].sort(by((s) => s.sortOrder, (s) => s.id))
  }),

  route('get', '/admin/cms/sections/:id', 'super', (ctx) => {
    const s = ctx.db.sections.find((x) => x.id === ctx.id())
    if (!s) throw notFound('NOT_FOUND', 'Section not found.')
    return s
  }),

  route('put', '/admin/cms/sections/:id', 'super', async (ctx) => {
    const section = ctx.db.sections.find((x) => x.id === ctx.id())
    if (!section) throw notFound('NOT_FOUND', 'Section not found.')
    const body = await ctx.body<{ title?: string; subtitle?: string; visible?: boolean | null; sortOrder?: number | null; config?: Record<string, unknown> | null }>()
    const c = new Checks()
    const title = c.text(body, 'title', { max: 150 })
    const subtitle = c.text(body, 'subtitle', { max: 300 })
    if (body.config !== undefined && body.config !== null) {
      if (typeof body.config !== 'object' || Array.isArray(body.config)) c.add('config', 'must be a JSON object')
      else if ('limit' in body.config) {
        const limit = body.config.limit
        if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 24) c.add('config', 'limit must be a whole number from 1 to 24')
      }
    }
    c.throwIfAny()
    section.title = title
    section.subtitle = subtitle
    if (typeof body.visible === 'boolean') section.visible = body.visible
    if (isNum(body.sortOrder)) section.sortOrder = body.sortOrder
    if (body.config) section.config = body.config
    section.updatedAt = iso()
    return section
  }),
]

// ---- collections -----------------------------------------------------------------------------------------------------

type CollectionRow = Db['collections'][number]

interface CollectionBody {
  name?: string
  slug?: string | null
  description?: string | null
  imageUrl?: string | null
  sortOrder?: number | null
  active?: boolean | null
}

function findCollection(ctx: Ctx): CollectionRow {
  const c = ctx.db.collections.find((x) => x.id === ctx.id())
  if (!c) throw notFound('NOT_FOUND', 'Collection not found.')
  return c
}

function collectionFields(body: CollectionBody) {
  const c = new Checks()
  const name = c.text(body, 'name', { required: true, max: 150 })
  const slug = blankToUndefined(body.slug)
  if (slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) c.add('slug', 'use lower-case letters, digits and single hyphens')
  const description = c.text(body, 'description', { max: 5000 })
  const image = blankToUndefined(body.imageUrl)
  mediaCheck(c, 'imageUrl', image)
  c.throwIfAny()
  return { name, slug, description: description || undefined, imageUrl: image }
}

export const collectionHandlers = [
  route('get', '/admin/cms/collections', 'super', (ctx) => [...ctx.db.collections].sort(by((c) => c.sortOrder, (c) => c.id)).map(collectionView)),

  route('put', '/admin/cms/collections/reorder', 'super', async (ctx) => {
    const body = await ctx.body<{ ids?: number[] }>()
    const sorted = [...ctx.db.collections].sort(by((c) => c.sortOrder, (c) => c.id))
    const ids = reorderIds(sorted, body.ids)
    ids.forEach((id, i) => {
      const c = ctx.db.collections.find((x) => x.id === id)
      if (c) c.sortOrder = (i + 1) * 10
    })
    return [...ctx.db.collections].sort(by((c) => c.sortOrder, (c) => c.id)).map(collectionView)
  }),

  route('get', '/admin/cms/collections/:id', 'super', (ctx) => collectionView(findCollection(ctx))),

  route('post', '/admin/cms/collections', 'super', async (ctx) => {
    const body = await ctx.body<CollectionBody>()
    const f = collectionFields(body)
    const slug = f.slug ?? uniqueSlug(slugify(f.name), (s) => ctx.db.collections.some((x) => x.slug === s))
    if (f.slug && ctx.db.collections.some((x) => x.slug === slug)) throw conflict('SLUG_TAKEN', 'That slug is already used by another collection.')
    const at = iso()
    const row: CollectionRow = {
      id: nextId(ctx.db, 'collection'),
      name: f.name,
      slug,
      description: f.description,
      imageUrl: f.imageUrl,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : Math.max(0, ...ctx.db.collections.map((c) => c.sortOrder)) + 10,
      active: body.active !== false,
      productIds: [],
      createdAt: at,
      updatedAt: at,
    }
    ctx.db.collections.push(row)
    return created(collectionView(row))
  }),

  route('put', '/admin/cms/collections/:id', 'super', async (ctx) => {
    const row = findCollection(ctx)
    const body = await ctx.body<CollectionBody>()
    const f = collectionFields(body)
    if (f.slug && f.slug !== row.slug) {
      if (ctx.db.collections.some((x) => x.slug === f.slug && x.id !== row.id)) throw conflict('SLUG_TAKEN', 'That slug is already used by another collection.')
      row.slug = f.slug
    }
    Object.assign(row, {
      name: f.name,
      description: f.description,
      imageUrl: f.imageUrl,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : row.sortOrder,
      active: typeof body.active === 'boolean' ? body.active : row.active,
      updatedAt: iso(),
    })
    return collectionView(row)
  }),

  route('delete', '/admin/cms/collections/:id', 'super', (ctx) => {
    const row = findCollection(ctx)
    ctx.db.collections = ctx.db.collections.filter((c) => c.id !== row.id)
    return null
  }),

  route('get', '/admin/cms/collections/:id/products', 'super', (ctx) => collectionProducts(ctx.db, findCollection(ctx))),

  route('put', '/admin/cms/collections/:id/products', 'super', async (ctx) => {
    const row = findCollection(ctx)
    const body = await ctx.body<{ productIds?: number[] }>()
    const ids = body.productIds
    if (!Array.isArray(ids) || !ids.every(isNum)) throw invalid({ field: 'productIds', message: 'must be a list of product ids' })
    if (new Set(ids).size !== ids.length) throw invalid({ field: 'productIds', message: 'must not contain duplicates' })
    const unknown = ids.find((id) => !ctx.db.products.some((p) => p.id === id))
    if (unknown !== undefined) throw notFound('PRODUCT_NOT_FOUND', `Product ${unknown} not found.`)
    row.productIds = [...ids]
    row.updatedAt = iso()
    return collectionProducts(ctx.db, row)
  }),
]

function collectionProducts(db: Db, row: CollectionRow) {
  return row.productIds.flatMap((productId, index) => {
    const p = db.products.find((x) => x.id === productId)
    return p ? [{ productId, name: p.name, slug: p.slug, status: p.status, sortOrder: index }] : []
  })
}

// ---- testimonials ----------------------------------------------------------------------------------------------------

type TestimonialRow = Db['testimonials'][number]

interface TestimonialBody {
  customerName?: string
  location?: string | null
  quote?: string
  rating?: number
  avatarUrl?: string | null
  sortOrder?: number | null
  active?: boolean | null
}

function testimonialFields(body: TestimonialBody) {
  const c = new Checks()
  const customerName = c.text(body, 'customerName', { required: true, max: 100 })
  const quote = c.text(body, 'quote', { required: true, max: 1000 })
  const location = c.text(body, 'location', { max: 100 })
  if (!isNum(body.rating) || !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) c.add('rating', 'must be between 1 and 5')
  const avatarUrl = blankToUndefined(body.avatarUrl)
  mediaCheck(c, 'avatarUrl', avatarUrl)
  c.throwIfAny()
  return { customerName, quote, location: location || undefined, rating: body.rating as number, avatarUrl }
}

function findTestimonial(ctx: Ctx): TestimonialRow {
  const t = ctx.db.testimonials.find((x) => x.id === ctx.id())
  if (!t) throw notFound('NOT_FOUND', 'Testimonial not found.')
  return t
}

const sortedTestimonials = (db: Db) => [...db.testimonials].sort(by((t) => t.sortOrder, (t) => t.id))

export const testimonialHandlers = [
  route('get', '/admin/cms/testimonials', 'super', (ctx) => sortedTestimonials(ctx.db)),

  route('put', '/admin/cms/testimonials/reorder', 'super', async (ctx) => {
    const body = await ctx.body<{ ids?: number[] }>()
    const ids = reorderIds(sortedTestimonials(ctx.db), body.ids)
    ids.forEach((id, i) => {
      const t = ctx.db.testimonials.find((x) => x.id === id)
      if (t) t.sortOrder = (i + 1) * 10
    })
    return sortedTestimonials(ctx.db)
  }),

  route('get', '/admin/cms/testimonials/:id', 'super', (ctx) => findTestimonial(ctx)),

  route('post', '/admin/cms/testimonials', 'super', async (ctx) => {
    const body = await ctx.body<TestimonialBody>()
    const f = testimonialFields(body)
    const at = iso()
    const row: TestimonialRow = {
      id: nextId(ctx.db, 'testimonial'),
      ...f,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : Math.max(0, ...ctx.db.testimonials.map((t) => t.sortOrder)) + 10,
      active: body.active !== false,
      createdAt: at,
      updatedAt: at,
    }
    ctx.db.testimonials.push(row)
    return created(row)
  }),

  route('put', '/admin/cms/testimonials/:id', 'super', async (ctx) => {
    const row = findTestimonial(ctx)
    const body = await ctx.body<TestimonialBody>()
    const f = testimonialFields(body)
    Object.assign(row, f, {
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : row.sortOrder,
      active: typeof body.active === 'boolean' ? body.active : row.active,
      updatedAt: iso(),
    })
    return row
  }),

  route('delete', '/admin/cms/testimonials/:id', 'super', (ctx) => {
    const row = findTestimonial(ctx)
    ctx.db.testimonials = ctx.db.testimonials.filter((t) => t.id !== row.id)
    return null
  }),
]

// ---- pages -----------------------------------------------------------------------------------------------------------

type PageRow = Db['pages'][number]

interface PageBody {
  slug?: string
  title?: string
  bodyHtml?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  published?: boolean | null
}

function pageFields(body: PageBody) {
  const c = new Checks()
  const slug = c.text(body, 'slug', { required: true, max: 120 })
  if (slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) c.add('slug', 'use lower-case letters, digits and single hyphens')
  const title = c.text(body, 'title', { required: true, max: 200 })
  const seoTitle = c.text(body, 'seoTitle', { max: 200 })
  const seoDescription = c.text(body, 'seoDescription', { max: 400 })
  if ((body.bodyHtml ?? '').length > 200000) c.add('bodyHtml', 'the page is too long')
  c.throwIfAny()
  // The real server sanitises with an allow-list on every write; the app's preview sanitiser implements the same list.
  return { slug, title, seoTitle: seoTitle || undefined, seoDescription: seoDescription || undefined, bodyHtml: sanitizePreviewHtml(body.bodyHtml ?? '') }
}

function findPage(ctx: Ctx): PageRow {
  const p = ctx.db.pages.find((x) => x.id === ctx.id())
  if (!p) throw notFound('NOT_FOUND', 'Page not found.')
  return p
}

export const pageHandlers = [
  route('get', '/admin/cms/pages', 'super', (ctx) => [...ctx.db.pages].sort(by((p) => p.slug))),

  route('get', '/admin/cms/pages/:id', 'super', (ctx) => findPage(ctx)),

  route('post', '/admin/cms/pages', 'super', async (ctx) => {
    const body = await ctx.body<PageBody>()
    const f = pageFields(body)
    if (ctx.db.pages.some((p) => p.slug === f.slug)) throw conflict('SLUG_TAKEN', 'A page with that slug already exists.')
    const at = iso()
    const row: PageRow = { id: nextId(ctx.db, 'page'), ...f, published: body.published !== false, createdAt: at, updatedAt: at }
    ctx.db.pages.push(row)
    return created(row)
  }),

  route('put', '/admin/cms/pages/:id', 'super', async (ctx) => {
    const row = findPage(ctx)
    const body = await ctx.body<PageBody>()
    const f = pageFields(body)
    if (ctx.db.pages.some((p) => p.slug === f.slug && p.id !== row.id)) throw conflict('SLUG_TAKEN', 'A page with that slug already exists.')
    Object.assign(row, f, { published: typeof body.published === 'boolean' ? body.published : row.published, updatedAt: iso() })
    return row
  }),

  route('delete', '/admin/cms/pages/:id', 'super', (ctx) => {
    const row = findPage(ctx)
    ctx.db.pages = ctx.db.pages.filter((p) => p.id !== row.id)
    return null
  }),
]

// ---- menus -----------------------------------------------------------------------------------------------------------

const MENUS: MenuGroup[] = ['HEADER', 'FOOTER_SHOP', 'FOOTER_HELP', 'FOOTER_COMPANY', 'SOCIAL']

interface MenuBody {
  menu?: MenuGroup
  label?: string
  url?: string
  sortOrder?: number | null
  active?: boolean | null
  openInNewTab?: boolean | null
}

function menuFields(body: MenuBody) {
  const c = new Checks()
  if (!body.menu || !MENUS.includes(body.menu)) c.add('menu', 'must be one of HEADER, FOOTER_SHOP, FOOTER_HELP, FOOTER_COMPANY, SOCIAL')
  const label = c.text(body, 'label', { required: true, max: 100 })
  const url = c.text(body, 'url', { required: true, max: 500 })
  linkCheck(c, 'url', url)
  c.throwIfAny()
  return { menu: body.menu as MenuGroup, label, url }
}

const menuItems = (db: Db, menu: string) => db.menus.filter((m) => m.menu === menu).sort(by((m) => m.sortOrder, (m) => m.id))

function findMenuItem(ctx: Ctx): MenuItem {
  const m = ctx.db.menus.find((x) => x.id === ctx.id())
  if (!m) throw notFound('NOT_FOUND', 'Menu item not found.')
  return m
}

export const menuHandlers = [
  route('get', '/admin/cms/menus', 'super', (ctx) => {
    const menu = ctx.str('menu')
    if (menu && !MENUS.includes(menu as MenuGroup)) throw badRequest('INVALID_PARAMETER', `Invalid value for parameter 'menu'.`)
    return [...ctx.db.menus].filter((m) => !menu || m.menu === menu).sort(by((m) => m.menu, (m) => m.sortOrder, (m) => m.id))
  }),

  route('put', '/admin/cms/menus/reorder', 'super', async (ctx) => {
    const body = await ctx.body<{ menu?: MenuGroup; ids?: number[] }>()
    if (!body.menu || !MENUS.includes(body.menu)) throw invalid({ field: 'menu', message: 'must be a valid menu' })
    const ids = reorderIds(menuItems(ctx.db, body.menu), body.ids)
    ids.forEach((id, i) => {
      const m = ctx.db.menus.find((x) => x.id === id)
      if (m) {
        m.sortOrder = (i + 1) * 10
        m.updatedAt = iso()
      }
    })
    return menuItems(ctx.db, body.menu)
  }),

  route('get', '/admin/cms/menus/:id', 'super', (ctx) => findMenuItem(ctx)),

  route('post', '/admin/cms/menus', 'super', async (ctx) => {
    const body = await ctx.body<MenuBody>()
    const f = menuFields(body)
    const row: MenuItem = {
      id: nextId(ctx.db, 'menu'),
      ...f,
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : Math.max(0, ...menuItems(ctx.db, f.menu).map((m) => m.sortOrder)) + 10,
      active: body.active !== false,
      openInNewTab: body.openInNewTab === true,
      updatedAt: iso(),
    }
    ctx.db.menus.push(row)
    return created(row)
  }),

  route('put', '/admin/cms/menus/:id', 'super', async (ctx) => {
    const row = findMenuItem(ctx)
    const body = await ctx.body<MenuBody>()
    const f = menuFields(body)
    Object.assign(row, f, {
      sortOrder: isNum(body.sortOrder) ? body.sortOrder : row.sortOrder,
      active: typeof body.active === 'boolean' ? body.active : row.active,
      openInNewTab: typeof body.openInNewTab === 'boolean' ? body.openInNewTab : row.openInNewTab,
      updatedAt: iso(),
    })
    return row
  }),

  route('delete', '/admin/cms/menus/:id', 'super', (ctx) => {
    const row = findMenuItem(ctx)
    ctx.db.menus = ctx.db.menus.filter((m) => m.id !== row.id)
    return null
  }),
]

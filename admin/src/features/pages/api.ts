import { api } from '../../api/client'

/** docs/api/cms.md, Pages. `bodyHtml` in responses is the server-sanitised HTML. */
export interface CmsPage {
  id: number
  slug: string
  title: string
  bodyHtml?: string
  seoTitle?: string
  seoDescription?: string
  published: boolean
  createdAt: string
  updatedAt: string
}

export interface CmsPageRequest {
  slug: string
  title: string
  bodyHtml: string | null
  seoTitle: string | null
  seoDescription: string | null
  published: boolean
}

/** Pages created by the database seed. The storefront footer and checkout link to them, so their address is fixed. */
export const SEEDED_SLUGS: readonly string[] = ['shipping-policy', 'return-policy', 'privacy-policy', 'terms', 'about', 'contact']

export function isSeeded(slug: string): boolean {
  return SEEDED_SLUGS.includes(slug)
}

export const pagesApi = {
  list: (signal?: AbortSignal) => api.get<CmsPage[]>('/admin/cms/pages', undefined, signal),
  get: (id: number, signal?: AbortSignal) => api.get<CmsPage>(`/admin/cms/pages/${id}`, undefined, signal),
  create: (input: CmsPageRequest) => api.post<CmsPage>('/admin/cms/pages', input),
  update: (id: number, input: CmsPageRequest) => api.put<CmsPage>(`/admin/cms/pages/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/cms/pages/${id}`),
}

export interface PageForm {
  slug: string
  title: string
  bodyHtml: string
  seoTitle: string
  seoDescription: string
  published: boolean
}

export type PageErrors = Partial<Record<keyof PageForm, string>>

export const emptyPageForm: PageForm = { slug: '', title: '', bodyHtml: '', seoTitle: '', seoDescription: '', published: true }

export function formFrom(p: CmsPage): PageForm {
  return { slug: p.slug, title: p.title, bodyHtml: p.bodyHtml ?? '', seoTitle: p.seoTitle ?? '', seoDescription: p.seoDescription ?? '', published: p.published }
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function validatePage(f: PageForm): PageErrors {
  const e: PageErrors = {}
  const slug = f.slug.trim()
  if (!slug) e.slug = 'Slug is required'
  else if (!SLUG.test(slug)) e.slug = 'Use lower-case letters, digits and single hyphens'
  else if (slug.length > 120) e.slug = 'At most 120 characters'
  if (!f.title.trim()) e.title = 'Title is required'
  else if (f.title.trim().length > 200) e.title = 'At most 200 characters'
  if (f.seoTitle.trim().length > 200) e.seoTitle = 'At most 200 characters'
  if (f.seoDescription.trim().length > 400) e.seoDescription = 'At most 400 characters'
  if (f.bodyHtml.length > 200000) e.bodyHtml = 'The page is too long (200,000 characters at most)'
  return e
}

export function toRequest(f: PageForm): CmsPageRequest {
  return {
    slug: f.slug.trim(),
    title: f.title.trim(),
    bodyHtml: f.bodyHtml,
    seoTitle: f.seoTitle.trim() || null,
    seoDescription: f.seoDescription.trim() || null,
    published: f.published,
  }
}

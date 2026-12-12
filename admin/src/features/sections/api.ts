import { api } from '../../api/client'

/** docs/api/cms.md, Homepage sections. The seven sections are fixed: no create or delete. */
export interface Section {
  id: number
  sectionKey: string
  title?: string
  subtitle?: string
  sortOrder: number
  visible: boolean
  config?: Record<string, unknown>
  updatedAt: string
}

export interface SectionRequest {
  title: string
  subtitle: string
  visible: boolean
  sortOrder: number | null
  config: Record<string, unknown>
}

export const SECTION_LABELS: Record<string, { name: string; description: string }> = {
  categories: { name: 'Shop by category', description: 'Tiles for the categories marked "show on home".' },
  new_arrivals: { name: 'New arrivals', description: 'The newest products.' },
  best_sellers: { name: 'Best sellers', description: 'The most-bought products.' },
  collections: { name: 'Collections', description: 'Curated collections.' },
  festive: { name: 'Festive edit', description: 'The festive banner and products.' },
  testimonials: { name: 'Testimonials', description: 'Customer quotes.' },
  newsletter: { name: 'Newsletter', description: 'The e-mail sign-up block.' },
}

export const sectionsApi = {
  list: (signal?: AbortSignal) => api.get<Section[]>('/admin/cms/sections', undefined, signal),
  update: (id: number, input: SectionRequest) => api.put<Section>(`/admin/cms/sections/${id}`, input),
  reorder: (ids: number[]) => api.put<Section[]>('/admin/cms/sections/reorder', { ids }),
}

/** The request that saves a section unchanged, with overrides. Other `config` keys are always preserved. */
export function requestFrom(s: Section, overrides: Partial<SectionRequest> = {}): SectionRequest {
  return { title: s.title ?? '', subtitle: s.subtitle ?? '', visible: s.visible, sortOrder: null, config: { ...(s.config ?? {}) }, ...overrides }
}

/** Sections whose `config` carries a `limit` (how many items to show). */
export function hasLimit(s: Section): boolean {
  return s.config !== undefined && 'limit' in s.config
}

/** `config.limit` must be a whole number from 1 to 24. */
export function limitError(text: string): string | null {
  const t = text.trim()
  if (!/^\d+$/.test(t)) return 'Enter a whole number from 1 to 24'
  const n = Number(t)
  return n >= 1 && n <= 24 ? null : 'Enter a whole number from 1 to 24'
}

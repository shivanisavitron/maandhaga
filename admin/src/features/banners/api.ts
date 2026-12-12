import { api } from '../../api/client'

export type BannerPlacement = 'HERO' | 'FESTIVE' | 'PROMO'
export type TextPosition = 'LEFT' | 'CENTER' | 'RIGHT'

export const PLACEMENTS: { value: BannerPlacement; label: string; hint: string }[] = [
  { value: 'HERO', label: 'Hero', hint: 'The large rotating banners at the top of the home page.' },
  { value: 'FESTIVE', label: 'Festive', hint: 'The festive strip further down the home page.' },
  { value: 'PROMO', label: 'Promo', hint: 'Small promotional banners.' },
]

/** docs/api/cms.md, Banners. Null fields are omitted by the API. */
export interface Banner {
  id: number
  placement: BannerPlacement
  title?: string
  subtitle?: string
  cta1Label?: string
  cta1Url?: string
  cta2Label?: string
  cta2Url?: string
  imageUrl: string
  mobileImageUrl?: string
  textPosition: TextPosition
  sortOrder: number
  active: boolean
  startsAt?: string
  endsAt?: string
  live: boolean
  createdAt: string
  updatedAt: string
}

export interface BannerRequest {
  placement: BannerPlacement
  title: string | null
  subtitle: string | null
  cta1Label: string | null
  cta1Url: string | null
  cta2Label: string | null
  cta2Url: string | null
  imageUrl: string
  mobileImageUrl: string | null
  textPosition: TextPosition
  sortOrder?: number | null
  active: boolean
  startsAt: string | null
  endsAt: string | null
}

export const bannersApi = {
  list: (placement: BannerPlacement, signal?: AbortSignal) => api.get<Banner[]>('/admin/cms/banners', { placement }, signal),
  create: (input: BannerRequest) => api.post<Banner>('/admin/cms/banners', input),
  update: (id: number, input: BannerRequest) => api.put<Banner>(`/admin/cms/banners/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/cms/banners/${id}`),
  reorder: (placement: BannerPlacement, ids: number[]) => api.put<Banner[]>('/admin/cms/banners/reorder', { placement, ids }),
}

/** The full request that re-saves a banner unchanged (used for the quick active toggle). */
export function requestFrom(b: Banner, overrides: Partial<BannerRequest> = {}): BannerRequest {
  return {
    placement: b.placement,
    title: b.title ?? null,
    subtitle: b.subtitle ?? null,
    cta1Label: b.cta1Label ?? null,
    cta1Url: b.cta1Url ?? null,
    cta2Label: b.cta2Label ?? null,
    cta2Url: b.cta2Url ?? null,
    imageUrl: b.imageUrl,
    mobileImageUrl: b.mobileImageUrl ?? null,
    textPosition: b.textPosition,
    sortOrder: b.sortOrder,
    active: b.active,
    startsAt: b.startsAt ?? null,
    endsAt: b.endsAt ?? null,
    ...overrides,
  }
}

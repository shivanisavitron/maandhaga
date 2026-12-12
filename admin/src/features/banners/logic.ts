import { blankToNull, isoToLocalInput, linkUrlError, localInputToIso, mediaUrlError } from '../settings/shared/validators'
import type { Banner, BannerPlacement, BannerRequest, TextPosition } from './api'

export interface BannerForm {
  placement: BannerPlacement
  title: string
  subtitle: string
  cta1Label: string
  cta1Url: string
  cta2Label: string
  cta2Url: string
  imageUrl: string
  mobileImageUrl: string
  textPosition: TextPosition
  active: boolean
  startsAt: string
  endsAt: string
}

export type BannerErrors = Partial<Record<keyof BannerForm, string>>

export function emptyForm(placement: BannerPlacement): BannerForm {
  return {
    placement,
    title: '',
    subtitle: '',
    cta1Label: '',
    cta1Url: '',
    cta2Label: '',
    cta2Url: '',
    imageUrl: '',
    mobileImageUrl: '',
    textPosition: 'LEFT',
    active: true,
    startsAt: '',
    endsAt: '',
  }
}

export function formFrom(b: Banner): BannerForm {
  return {
    placement: b.placement,
    title: b.title ?? '',
    subtitle: b.subtitle ?? '',
    cta1Label: b.cta1Label ?? '',
    cta1Url: b.cta1Url ?? '',
    cta2Label: b.cta2Label ?? '',
    cta2Url: b.cta2Url ?? '',
    imageUrl: b.imageUrl,
    mobileImageUrl: b.mobileImageUrl ?? '',
    textPosition: b.textPosition,
    active: b.active,
    startsAt: isoToLocalInput(b.startsAt),
    endsAt: isoToLocalInput(b.endsAt),
  }
}

/** Mirrors the API rules (lengths, URL forms, schedule order). */
export function validateBanner(f: BannerForm): BannerErrors {
  const e: BannerErrors = {}
  if (f.title.trim().length > 200) e.title = 'At most 200 characters'
  if (f.subtitle.trim().length > 300) e.subtitle = 'At most 300 characters'
  if (f.cta1Label.trim().length > 60) e.cta1Label = 'At most 60 characters'
  if (f.cta2Label.trim().length > 60) e.cta2Label = 'At most 60 characters'
  const l1 = linkUrlError(f.cta1Url)
  if (l1) e.cta1Url = l1
  const l2 = linkUrlError(f.cta2Url)
  if (l2) e.cta2Url = l2
  if (!f.imageUrl.trim()) e.imageUrl = 'Choose a desktop image'
  else {
    const m = mediaUrlError(f.imageUrl)
    if (m) e.imageUrl = m
  }
  const mm = mediaUrlError(f.mobileImageUrl)
  if (mm) e.mobileImageUrl = mm
  const s = f.startsAt ? new Date(f.startsAt).getTime() : null
  const en = f.endsAt ? new Date(f.endsAt).getTime() : null
  if (f.startsAt && Number.isNaN(s)) e.startsAt = 'Enter a valid date and time'
  if (f.endsAt && Number.isNaN(en)) e.endsAt = 'Enter a valid date and time'
  if (s !== null && en !== null && !Number.isNaN(s) && !Number.isNaN(en) && en <= s) e.endsAt = 'The end must be after the start'
  return e
}

export function toRequest(f: BannerForm, sortOrder?: number | null): BannerRequest {
  return {
    placement: f.placement,
    title: blankToNull(f.title),
    subtitle: blankToNull(f.subtitle),
    cta1Label: blankToNull(f.cta1Label),
    cta1Url: blankToNull(f.cta1Url),
    cta2Label: blankToNull(f.cta2Label),
    cta2Url: blankToNull(f.cta2Url),
    imageUrl: f.imageUrl.trim(),
    mobileImageUrl: blankToNull(f.mobileImageUrl),
    textPosition: f.textPosition,
    sortOrder: sortOrder ?? null,
    active: f.active,
    startsAt: localInputToIso(f.startsAt),
    endsAt: localInputToIso(f.endsAt),
  }
}

/** Short human text for the schedule column. */
export function scheduleText(b: Pick<Banner, 'startsAt' | 'endsAt'>, format: (iso: string) => string): string {
  if (!b.startsAt && !b.endsAt) return 'Always'
  if (b.startsAt && b.endsAt) return `${format(b.startsAt)} to ${format(b.endsAt)}`
  if (b.startsAt) return `From ${format(b.startsAt)}`
  return `Until ${format(b.endsAt!)}`
}

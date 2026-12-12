import { api } from '../../api/client'
import type { Palette } from './contrast'

export interface ThemeContrast {
  charcoalOnWhite: number
  charcoalOnBeige: number
  mutedOnWhite: number
  mutedOnBeige: number
  minimumRecommended: number
  passesAA: boolean
}

export interface ThemeDto {
  colors: Palette
  contrast: ThemeContrast
}

/** Public config, read only for the brand name shown in the live preview. */
export interface PublicSiteBrand {
  brand?: { name?: string; tagline?: string }
  announcement?: { enabled?: boolean; text?: string }
}

export const themeApi = {
  get: (signal?: AbortSignal) => api.get<ThemeDto>('/admin/cms/theme', undefined, signal),
  update: (colors: Palette) => api.put<ThemeDto>('/admin/cms/theme', colors),
  siteConfig: (signal?: AbortSignal) => api.get<PublicSiteBrand>('/site/config', undefined, signal),
}

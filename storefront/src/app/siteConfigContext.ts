import { createContext, useContext } from 'react'
import { DEFAULT_SITE_CONFIG } from '../config/defaults'
import type { SiteConfig } from '../types/site'

export interface SiteConfigState {
  /** Always populated: CMS values once loaded, the built-in fallbacks while loading or after a failure. */
  config: SiteConfig
  status: 'loading' | 'ready' | 'error'
  retry: () => void
}

export const SiteConfigContext = createContext<SiteConfigState>({
  config: DEFAULT_SITE_CONFIG,
  status: 'loading',
  retry: () => undefined,
})

/** `const { config } = useSiteConfig()` - brand, theme, menus, contact, social, SEO defaults, business flags. */
export function useSiteConfig(): SiteConfigState {
  return useContext(SiteConfigContext)
}

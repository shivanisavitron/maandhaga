import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { siteApi } from '../api/site'
import { DEFAULT_SITE_CONFIG } from '../config/defaults'
import { SiteConfigContext, type SiteConfigState } from './siteConfigContext'
import type { SiteConfig } from '../types/site'
import { applyTheme } from '../utils/theme'
import { mediaUrl } from '../utils/url'

/** Merge defensively: the server omits null fields, and a partial answer must never crash the layout. */
function withDefaults(c: Partial<SiteConfig>): SiteConfig {
  const d = DEFAULT_SITE_CONFIG
  return {
    brand: { ...d.brand, ...c.brand },
    theme: { colors: { ...c.theme?.colors } },
    announcement: { ...d.announcement, ...c.announcement },
    menus: { ...d.menus, ...c.menus },
    contact: { ...c.contact },
    social: { ...c.social },
    seo: { ...d.seo, ...c.seo },
    newsletter: { ...c.newsletter },
    business: {
      cod: { ...d.business.cod, ...c.business?.cod },
      shipping: { ...d.business.shipping, ...c.business?.shipping },
      payments: { ...d.business.payments, ...c.business?.payments },
      tax: { ...d.business.tax, ...c.business?.tax },
      returns: { ...d.business.returns, ...c.business?.returns },
    },
  }
}

/** Loads GET /site/config once on start, applies the theme to :root, sets default title/meta/favicon. */
export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG)
  const [status, setStatus] = useState<SiteConfigState['status']>('loading')
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    siteApi.config(controller.signal).then(
      (c) => {
        if (controller.signal.aborted) return
        setConfig(withDefaults(c))
        setStatus('ready')
      },
      () => {
        if (!controller.signal.aborted) setStatus('error')
      },
    )
    return () => controller.abort()
  }, [nonce])

  useEffect(() => {
    applyTheme(config.theme.colors)
  }, [config.theme.colors])

  const retry = useCallback(() => {
    setStatus('loading')
    setNonce((n) => n + 1)
  }, [])
  const value = useMemo(() => ({ config, status, retry }), [config, status, retry])
  const favicon = mediaUrl(config.brand.faviconUrl) ?? '/favicon.svg'

  return (
    <SiteConfigContext.Provider value={value}>
      <Helmet defaultTitle={config.seo.defaultTitle ?? config.brand.name} titleTemplate={`%s | ${config.brand.name}`}>
        <meta name="description" content={config.seo.defaultDescription ?? config.brand.tagline} />
        <meta name="theme-color" content={config.theme.colors.white ?? '#FFFFFF'} />
        <meta property="og:site_name" content={config.brand.name} />
        <link rel="icon" href={favicon} />
      </Helmet>
      {children}
    </SiteConfigContext.Provider>
  )
}

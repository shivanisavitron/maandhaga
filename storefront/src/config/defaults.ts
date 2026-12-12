import type { SiteConfig } from '../types/site'

/**
 * Shown ONLY while GET /site/config is loading or when it failed (docs/PLAN.md section 10): the brand strings and
 * business defaults of PLAN sections 0 and 4. Once the config loads, the CMS values always win.
 */
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  brand: { name: 'MAANDHAGA', tagline: 'Elegance Woven in Tradition.' },
  theme: { colors: {} },
  announcement: { enabled: false },
  menus: { HEADER: [], FOOTER_SHOP: [], FOOTER_HELP: [], FOOTER_COMPANY: [], SOCIAL: [] },
  contact: {},
  social: {},
  seo: {
    defaultTitle: 'MAANDHAGA - Elegance Woven in Tradition',
    defaultDescription: 'Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.',
  },
  newsletter: {},
  business: {
    cod: { enabled: true, fee: 49, maxOrderAmount: 10000 },
    shipping: { freeThreshold: 1999, flatRate: 99 },
    payments: { onlineEnabled: false },
    tax: { pricesInclusive: true, gstRatePercent: 5 },
    returns: { windowDays: 7 },
  },
}

/** Links offered in the footer when the CMS has no footer menu configured: the seeded policy pages. */
export const FALLBACK_POLICY_LINKS = [
  { label: 'Shipping Policy', url: '/pages/shipping-policy', openInNewTab: false },
  { label: 'Return Policy', url: '/pages/return-policy', openInNewTab: false },
  { label: 'Privacy Policy', url: '/pages/privacy-policy', openInNewTab: false },
  { label: 'Terms & Conditions', url: '/pages/terms', openInNewTab: false },
]

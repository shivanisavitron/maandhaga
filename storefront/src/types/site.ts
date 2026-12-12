/** GET /site/config and GET /pages/{slug} (docs/api/cms.md). */

export interface MenuLink {
  label: string
  url: string
  openInNewTab: boolean
}

export type MenuKey = 'HEADER' | 'FOOTER_SHOP' | 'FOOTER_HELP' | 'FOOTER_COMPANY' | 'SOCIAL'

export interface ThemeColors {
  white: string
  beige: string
  nude: string
  charcoal: string
  muted: string
}

export interface SiteConfig {
  brand: { name: string; tagline: string; logoUrl?: string; faviconUrl?: string }
  theme: { colors: Partial<ThemeColors> }
  announcement: { enabled: boolean; text?: string; link?: string }
  menus: Record<MenuKey, MenuLink[]>
  contact: { email?: string; phone?: string; address?: string }
  social: { instagram?: string; facebook?: string; pinterest?: string; youtube?: string; whatsapp?: string }
  seo: { defaultTitle?: string; defaultDescription?: string }
  newsletter: { title?: string; subtitle?: string }
  business: {
    cod: { enabled: boolean; fee: number; maxOrderAmount: number }
    shipping: { freeThreshold: number; flatRate: number }
    payments: { onlineEnabled: boolean }
    tax: { pricesInclusive: boolean; gstRatePercent: number }
    returns: { windowDays: number }
  }
}

export interface CmsPage {
  slug: string
  title: string
  bodyHtml: string
  seoTitle?: string
  seoDescription?: string
  updatedAt?: string
}

export interface NewsletterResult {
  subscribed: boolean
  message: string
}
